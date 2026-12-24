import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  Coins,
  Crosshair,
  Eye,
  Film,
  Flame,
  Keyboard,
  Layers,
  Play,
  RotateCcw,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Undo2,
  Users,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
} from 'lucide-react';
import type { GameAppProps } from '../../hub/types';
import { CardHandFan } from '../../hub/CardHandFan';
import { GameMenu } from '../../hub/GameMenu';
import { generateCryptoSeed, resolveGameSeed } from '../../hub/random';
import { SeedInputRow } from '../../hub/SeedControls';
import { TableDialog } from '../../hub/TableDialog';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsTouch } from '../../hub/useViewport';
import { SwdbCombatCutsceneModal, SwdbHotkeysModal } from './SwdbCombatCutsceneModal';
import { takeAiStep } from './ai';
import {
  BaseCardView,
  CompactForceMeter,
  damageTokenFor,
  DeckCardView,
  FactionEmblem,
  PlanetOrb,
  resourceTokenFor,
} from './CardView';
import { baseImageUrl, cardImageUrl, getBaseDef, getCardDef, otherFaction } from './data';
import {
  activateBaseAbility,
  activateCardAbility,
  attackGalaxyCard,
  attackOpponent,
  canAttackGalaxyCard,
  canPurchaseGalaxyCard,
  canPurchaseOuterRimPilot,
  canTargetGalaxyCardAffiliation,
  chooseNextBase,
  createStarWarsDeckGame,
  DEFAULT_SETTINGS,
  endTurn,
  getBaseAbilityAvailability,
  getCardAbilityAvailability,
  getEffectiveCardAttack,
  getEffectivePurchaseCost,
  getOpponent,
  getPlayer,
  getReadyTotalAttack,
  getReadyUnitAttack,
  getRecoverCandidates,
  hasForce,
  isSimpleAutoPlayCard,
  playAllSimpleCards,
  playCard,
  purchaseGalaxyCard,
  purchaseOuterRimPilot,
  resolveChoiceResOrRepair,
  resolveChooseDamageTarget,
  resolveCoruscantScry,
  resolveDestroyCapitalShip,
  resolveDiscardFromHand,
  resolveExileCards,
  resolveExileGalaxyRow,
  resolveFreeAcquire,
  resolveInquisitorChoice,
  resolveJawaBuyDiscard,
  resolveJerjerrodScry,
  resolveOpponentChoice,
  resolvePeekOpponentHand,
  resolveRecoverDiscard,
  resolveRevealGalaxyTop,
  resolveTatooineSwap,
} from './engine';
import { SwdbHelpCard, type HelpInspectTarget, type HelpTab } from './SwdbHelpCard';
import {
  attackGalaxyShip,
  canPayOffNeutral,
  getRowShipAttack,
  payOffNeutral,
  resolvePick,
} from './expansionEngine';
import {
  ExpansionSetupFields,
  FactionArt,
  normalizeLobbySettings,
  PickPromptDialog,
  settingsFactions,
  startingBaseLabel,
} from './ExpansionUI';
import {
  canSeatBuyAffiliation,
  enemyFaction,
  factionLong,
  factionPlural,
  factionShort,
  isEnemyAffiliation,
  isExpansionGame,
  seatFaction,
} from './factions';
import { SWDB_CUTOUT_ASSETS } from './swdbCutoutAssets';
import type {
  ActiveBaseState,
  CardInstance,
  Faction,
  GameActionEvent,
  MatchSettings,
  PendingPrompt,
  StarWarsDeckState,
} from './types';
import './starWarsDeckbuilding.css';

import {
  computeBaseDamagePreview,
  computeShipDamagePreview,
  getPromptSummary,
  SWDB_SETUP_WAVES,
  type CombatFeedback,
  type LogFilter,
  type PileViewKind,
  type SetupMode,
} from './viewHelpers';
import { SwdbLanLobby, SwdbSetup } from './components/SwdbSetup';
import { PromptModal } from './components/SwdbPromptModal';
import { PileInspectorModal } from './components/SwdbPileInspectorModal';

export const StarWarsDeckbuildingApp: React.FC<GameAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const [gameState, setGameState] = useState<StarWarsDeckState | null>(null);
  const [undoStack, setUndoStack] = useState<StarWarsDeckState[]>([]);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);

  // Setup state
  const [setupMode, setSetupMode] = useState<SetupMode>(initialRoomCode ? 'lan' : 'ai');
  const [humanFaction, setHumanFaction] = useState<Faction>('rebel');
  // Empty callsign = use the seat's faction name
  const [empireName, setEmpireName] = useState('');
  const [rebelName, setRebelName] = useState('');
  const [settings, setSettings] = useState<MatchSettings>(DEFAULT_SETTINGS);
  const [usePrivacyCurtain, setUsePrivacyCurtain] = useState(true);
  const [privacyHandoffFor, setPrivacyHandoffFor] = useState<Faction | null>(null);
  const [seedInput, setSeedInput] = useState('');

  // LAN setup inputs
  const [lanPlayerName, setLanPlayerName] = useState('Commander');
  const [lanRoomInput, setLanRoomInput] = useState(initialRoomCode ?? 'CANTINA');

  // Interactive table UI state
  const [selectedAttackers, setSelectedAttackers] = useState<string[]>([]);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTarget, setHelpTarget] = useState<HelpInspectTarget>(null);
  const [helpInitialTab, setHelpInitialTab] = useState<HelpTab>('rules');
  const [pileView, setPileView] = useState<PileViewKind>(null);
  const [showChronicleDrawer, setShowChronicleDrawer] = useState(false);
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [multiSelectUids, setMultiSelectUids] = useState<string[]>([]);
  const [failedDiscardUrl, setFailedDiscardUrl] = useState<string | null>(null);
  const [failedOppDiscardUrl, setFailedOppDiscardUrl] = useState<string | null>(null);
  const [combatFeedback, setCombatFeedback] = useState<CombatFeedback | null>(null);
  const combatTimerRef = useRef<number | null>(null);
  const [handTucked, setHandTucked] = useState(false);
  const [spotlightQueue, setSpotlightQueue] = useState<GameActionEvent[]>([]);
  const [clashQueue, setClashQueue] = useState<GameActionEvent[]>([]);
  const [clashPeekBoard, setClashPeekBoard] = useState(false);
  const [showHotkeysModal, setShowHotkeysModal] = useState(false);
  // Fingers, not a mouse: prompts say "tap" and drop the keyboard hints.
  const isTouch = useIsTouch();
  const [menuToast, setMenuToast] = useState<string | null>(null);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('star-wars-deckbuilding');
  const lastSeenEventIdRef = useRef<number>(0);

  const handleToggleCutscenes = useCallback(() => {
    const nextVal = !cutscenesEnabled;
    toggleCutscenes();
    if (!nextVal) {
      setClashQueue([]);
      setClashPeekBoard(false);
      setSpotlightQueue([]);
    }
    setMenuToast(nextVal ? 'Cutscenes ON' : 'Cutscenes OFF');
    window.setTimeout(() => setMenuToast(null), 1600);
  }, [cutscenesEnabled, toggleCutscenes]);

  const openInspector = useCallback((target: NonNullable<HelpInspectTarget>) => {
    setHelpTarget(target);
    setHelpInitialTab('inspect');
    setHelpOpen(true);
  }, []);

  const openGuide = useCallback((tab: HelpTab = 'rules') => {
    setHelpTarget(null);
    setHelpInitialTab(tab);
    setHelpOpen(true);
  }, []);

  const triggerCombatFeedback = useCallback(
    (text: string, tone: CombatFeedback['tone'], targetKey?: string) => {
      if (combatTimerRef.current) {
        window.clearTimeout(combatTimerRef.current);
      }
      setCombatFeedback({ id: Date.now(), text, tone, targetKey });
      combatTimerRef.current = window.setTimeout(() => {
        setCombatFeedback(null);
        combatTimerRef.current = null;
      }, 1600);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (combatTimerRef.current) {
        window.clearTimeout(combatTimerRef.current);
      }
    };
  }, []);

  const lan = useLanRoom<StarWarsDeckState>({
    gameType: 'star-wars-deckbuilding',
    initialRoomCode,
    maxPlayers: 2,
    setLocalState: setGameState,
    onStateSync: (synced) => {
      if (synced) {
        setGameState(synced);
        setSelectedAttackers([]);
        setMultiSelectUids([]);
      }
    },
  });
  useSeedForOneGame(gameState, lan.roomId, setSeedInput);

  const isLan = Boolean(lan.roomId);

  // Reset multi-select when prompt changes
  useEffect(() => {
    setMultiSelectUids([]);
  }, [gameState?.prompt?.type, gameState?.version]);

  // Clear invalid selected attackers when state updates
  useEffect(() => {
    if (!gameState) {
      setSelectedAttackers([]);
      return;
    }
    const active = getPlayer(gameState, gameState.activeFaction);
    const validReady = new Set(
      [...active.inPlay, ...active.capitalShips].filter((c) => !c.attacked).map((c) => c.uid)
    );
    setSelectedAttackers((prev) => prev.filter((uid) => validReady.has(uid)));
  }, [gameState]);

  const commitMove = useCallback(
    (updater: (prev: StarWarsDeckState) => StarWarsDeckState, recordUndo = true) => {
      if (isLan) {
        lan.mutateShared((prev) => updater(prev));
        return;
      }
      if (!gameState) return;
      const next = updater(gameState);
      if (next === gameState) return;
      if (recordUndo && next.canUndo && next.activeFaction === gameState.activeFaction) {
        setUndoStack((stack) => [...stack.slice(-15), gameState]);
      } else {
        setUndoStack([]);
      }
      if (
        usePrivacyCurtain &&
        next.activeFaction !== gameState.activeFaction &&
        !next.winner &&
        !next.players[0].isAI &&
        !next.players[1].isAI
      ) {
        setPrivacyHandoffFor(next.activeFaction);
      }
      setGameState(next);
    },
    [gameState, isLan, lan, usePrivacyCurtain]
  );

  const handleUndo = useCallback(() => {
    if (isLan || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));
    setGameState(prev);
    setSelectedAttackers([]);
  }, [isLan, undoStack]);

  // Staged tabletop setup animation: base board -> bases -> Force & decks -> Galaxy Row -> opening hand
  const setupAnim = useSetupChoreography({
    matchKey: gameState ? `${gameState.seed}-${setupRunSeq}` : null,
    waves: SWDB_SETUP_WAVES,
    enabled: Boolean(gameState && gameState.turn === 1 && !gameState.winner),
    settleDurationMs: 620,
  });

  // Queue newly emitted engine action events into 2-Card Combat Cutscene Pop-up or Card Action Spotlight (when Cutscenes ON)
  useEffect(() => {
    if (!gameState) {
      lastSeenEventIdRef.current = 0;
      setSpotlightQueue([]);
      setClashQueue([]);
      setClashPeekBoard(false);
      return;
    }
    const events = gameState.recentEvents ?? [];
    if (events.length === 0) return;
    const fresh = events.filter((ev) => ev.id > lastSeenEventIdRef.current);
    if (fresh.length === 0) return;
    lastSeenEventIdRef.current = fresh[fresh.length - 1].id;
    if (!cutscenesEnabled) return;

    const clashes: GameActionEvent[] = [];
    const spotlights: GameActionEvent[] = [];
    for (const ev of fresh) {
      if (ev.kind === 'attack' && (ev.targetCardDefId || ev.targetBaseDefId)) {
        clashes.push(ev);
      } else {
        spotlights.push(ev);
      }
    }
    if (clashes.length > 0) {
      setClashQueue((prev) => [...prev, ...clashes].slice(-4));
    }
    if (spotlights.length > 0) {
      setSpotlightQueue((prev) => [...prev, ...spotlights].slice(-5));
    }
  }, [gameState, cutscenesEnabled]);

  const activeClash = clashQueue[0] ?? null;
  const activeSpotlight = activeClash ? null : spotlightQueue[0] ?? null;
  useEffect(() => {
    if (!activeSpotlight) return;
    const duration =
      activeSpotlight.kind === 'discard' || activeSpotlight.kind === 'base-trigger'
        ? 1550
        : activeSpotlight.kind === 'attack'
        ? 1350
        : 1100;
    const timer = window.setTimeout(() => {
      setSpotlightQueue((prev) => prev.slice(1));
    }, duration);
    return () => window.clearTimeout(timer);
  }, [activeSpotlight?.id]);

  // AI step timer (paced cleanly so players can follow every card, discard, attack & base trigger!)
  const aiTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (!gameState || gameState.winner || isLan || setupAnim.isAnimating || activeClash) return;
    const activePlayer = getPlayer(gameState, gameState.activeFaction);
    const promptOwnerIsAI = gameState.prompt
      ? getPlayer(gameState, gameState.prompt.faction).isAI
      : activePlayer.isAI;

    if (!promptOwnerIsAI) return;

    const latestEv = gameState.recentEvents?.[gameState.recentEvents.length - 1];
    const stepDelay =
      latestEv && (latestEv.kind === 'attack' || latestEv.kind === 'discard' || latestEv.kind === 'base-trigger')
        ? 1050
        : 760;

    aiTimerRef.current = window.setTimeout(() => {
      setGameState((curr) => {
        if (!curr || curr.winner) return curr;
        return takeAiStep(curr);
      });
    }, stepDelay);

    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, [gameState, isLan, setupAnim.isAnimating, activeClash]);

  // Determine viewing perspective (which faction sits at the bottom of the screen)
  const viewerFaction: Faction = useMemo(() => {
    if (!gameState) return 'rebel';
    if (isLan) {
      if (lan.controlledPlayerId === 'empire' || lan.controlledPlayerId === 'rebel') {
        return lan.controlledPlayerId;
      }
      return gameState.activeFaction;
    }
    if (gameState.players[0].isAI && !gameState.players[1].isAI) return 'rebel';
    if (gameState.players[1].isAI && !gameState.players[0].isAI) return 'empire';
    return gameState.activeFaction;
  }, [gameState, isLan, lan.controlledPlayerId]);

  const canActNow = useMemo(() => {
    if (!gameState || gameState.winner || setupAnim.isAnimating) return false;
    const actingFaction = gameState.prompt ? gameState.prompt.faction : gameState.activeFaction;
    const actingPlayer = getPlayer(gameState, actingFaction);
    if (actingPlayer.isAI) return false;
    if (isLan) {
      return lan.controlledPlayerId === actingFaction;
    }
    return privacyHandoffFor === null;
  }, [gameState, isLan, lan.controlledPlayerId, privacyHandoffFor, setupAnim.isAnimating]);

  const isMyTurn = Boolean(gameState && gameState.activeFaction === viewerFaction && canActNow);

  const canPlayAnySimple = useMemo(() => {
    if (!gameState || !isMyTurn || gameState.prompt) return false;
    const myPlayer = getPlayer(gameState, viewerFaction);
    return myPlayer.hand.some((c) => isSimpleAutoPlayCard(getCardDef(c.defId)));
  }, [gameState, isMyTurn, viewerFaction]);

  // Global keyboard shortcuts: 1-9 Play Card, A Play All, E End Turn, P Peek Board, H Hand Tuck, L Log, C Cutscenes, ? Guide, Esc cancel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.key === 'Escape' && showHotkeysModal) {
        e.preventDefault();
        setShowHotkeysModal(false);
        return;
      }
      if (e.key === 'Escape' && helpOpen) {
        e.preventDefault();
        setHelpOpen(false);
        return;
      }
      if (e.key === 'Escape' && pileView) {
        e.preventDefault();
        setPileView(null);
        return;
      }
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
        if (showHotkeysModal) {
          setShowHotkeysModal(false);
          return;
        }
        if (activeClash) {
          if (clashPeekBoard) {
            setClashPeekBoard(false);
          } else {
            setClashQueue((prev) => prev.slice(1));
          }
          return;
        }
        if (helpOpen) {
          setHelpOpen(false);
          return;
        }
        if (pileView) {
          setPileView(null);
          return;
        }
        if (showChronicleDrawer) {
          setShowChronicleDrawer(false);
          return;
        }
        if (selectedAttackers.length > 0) {
          setSelectedAttackers([]);
        }
        return;
      }

      if (activeClash) {
        if (e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          setClashPeekBoard((v) => !v);
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setClashPeekBoard(false);
          setClashQueue((prev) => prev.slice(1));
          return;
        }
        return;
      }

      if (e.key === 'g' || e.key === 'G') {
        if (!gameState || gameState.winner || showHotkeysModal || pileView || privacyHandoffFor !== null || activeClash) {
          return;
        }
        e.preventDefault();
        setHelpTarget(null);
        setHelpInitialTab('rules');
        setHelpOpen((v) => !v);
        return;
      }

      if (!gameState || gameState.winner || showHotkeysModal || helpOpen || pileView || privacyHandoffFor !== null) {
        return;
      }

      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        handleToggleCutscenes();
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setHandTucked((v) => !v);
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        setShowChronicleDrawer((v) => !v);
        return;
      }

      if (showChronicleDrawer || gameState.prompt || !isMyTurn) return;

      // 1-9 plays card from player's hand
      if (/^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        const myP = getPlayer(gameState, viewerFaction);
        const card = myP.hand[idx];
        if (card) {
          e.preventDefault();
          commitMove((s) => playCard(s, card.uid));
        }
        return;
      }

      // A triggers Play All simple cards
      if (e.key === 'a' || e.key === 'A') {
        if (canPlayAnySimple) {
          e.preventDefault();
          commitMove((s) => playAllSimpleCards(s));
        }
        return;
      }

      // E ends turn
      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        setSelectedAttackers([]);
        commitMove((s) => endTurn(s), false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    showHotkeysModal,
    activeClash,
    clashPeekBoard,
    helpOpen,
    pileView,
    showChronicleDrawer,
    selectedAttackers.length,
    privacyHandoffFor,
    gameState,
    isMyTurn,
    viewerFaction,
    canPlayAnySimple,
    commitMove,
    handleToggleCutscenes,
    setupAnim.isAnimating,
    setupAnim.skip,
  ]);

  // Start local / vs-AI game
  const startOfflineGame = (freshRematch = false) => {
    const seatIds = settingsFactions(settings);
    // Default callsigns follow the chosen factions
    const nameFor = (seat: Faction, typed: string) => typed.trim() || factionLong(seatIds[seat]);
    const state = createStarWarsDeckGame({
      empireName:
        setupMode === 'ai'
          ? humanFaction === 'empire'
            ? nameFor('empire', empireName)
            : `${factionPlural(seatIds.empire)} AI`
          : nameFor('empire', empireName),
      rebelName:
        setupMode === 'ai'
          ? humanFaction === 'rebel'
            ? nameFor('rebel', rebelName)
            : `${factionPlural(seatIds.rebel)} AI`
          : nameFor('rebel', rebelName),
      empireAI: setupMode === 'ai' && humanFaction !== 'empire',
      rebelAI: setupMode === 'ai' && humanFaction !== 'rebel',
      settings,
      seed: freshRematch ? generateCryptoSeed() : resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    setUndoStack([]);
    setSelectedAttackers([]);
    setPrivacyHandoffFor(null);
    setShowChronicleDrawer(false);
    setGameState(state);
  };

  // Start LAN game from lobby
  const handleStartLanGame = async () => {
    if (!lan.lobby || lan.lobby.members.length < 2) return;
    const members = lan.lobby.members;
    const empMember = members.find((m) => m.meta?.faction === 'empire') ?? members[0];
    const rebMember = members.find((m) => m.clientId !== empMember.clientId) ?? members[1];
    const lanSettings: MatchSettings = normalizeLobbySettings(lan.lobby.settings);
    const lobbySeed =
      typeof lan.lobby.settings?.seed === 'number' && Number.isFinite(lan.lobby.settings.seed)
        ? lan.lobby.settings.seed
        : resolveGameSeed(seedInput);
    const initial = createStarWarsDeckGame({
      empireName: empMember.name || factionPlural(settingsFactions(lanSettings).empire),
      rebelName: rebMember.name || factionPlural(settingsFactions(lanSettings).rebel),
      empireAI: false,
      rebelAI: false,
      settings: lanSettings,
      seed: lobbySeed,
    });
    await lan.startGame(initial, {
      empire: empMember.clientId,
      rebel: rebMember.clientId,
    });
  };

  const handleBackToSetup = async () => {
    if (isLan) {
      await lan.leaveRoom();
    }
    setGameState(null);
    setUndoStack([]);
    setPrivacyHandoffFor(null);
    setShowChronicleDrawer(false);
  };

  // === RENDER LAN LOBBY ===
  if (isLan && lan.phase === 'lobby' && lan.lobby) {
    return (
      <SwdbLanLobby
        lan={lan}
        handleBackToSetup={handleBackToSetup}
        handleStartLanGame={handleStartLanGame}
      />
    );
  }

  // === RENDER SETUP SCREEN ===
  if (!gameState) {
    return (
      <SwdbSetup
        onBackHome={onBackHome}
        openGuide={openGuide}
        settings={settings}
        setSettings={setSettings}
        setupMode={setupMode}
        setSetupMode={setSetupMode}
        humanFaction={humanFaction}
        setHumanFaction={setHumanFaction}
        empireName={empireName}
        setEmpireName={setEmpireName}
        rebelName={rebelName}
        setRebelName={setRebelName}
        usePrivacyCurtain={usePrivacyCurtain}
        setUsePrivacyCurtain={setUsePrivacyCurtain}
        lanPlayerName={lanPlayerName}
        setLanPlayerName={setLanPlayerName}
        lanRoomInput={lanRoomInput}
        setLanRoomInput={setLanRoomInput}
        seedInput={seedInput}
        setSeedInput={setSeedInput}
        lan={lan}
        startOfflineGame={startOfflineGame}
        helpOpen={helpOpen}
        setHelpOpen={setHelpOpen}
        helpTarget={helpTarget}
        setHelpTarget={setHelpTarget}
        helpInitialTab={helpInitialTab}
        setHelpInitialTab={setHelpInitialTab}
      />
    );
  }

  // === ACTIVE GAME TABLE ===
  const myFaction = viewerFaction;
  const oppFaction = otherFaction(myFaction);
  const empireId = seatFaction(gameState, 'empire');
  const rebelId = seatFaction(gameState, 'rebel');
  const myId = seatFaction(gameState, myFaction);
  const oppId = seatFaction(gameState, oppFaction);
  const myPlayer = getPlayer(gameState, myFaction);
  const oppPlayer = getPlayer(gameState, oppFaction);
  const empirePlayer = gameState.players[0];
  const rebelPlayer = gameState.players[1];
  const activePlayer = getPlayer(gameState, gameState.activeFaction);
  const basesToWin = gameState.settings.basesToWin;
  // Empire's score = Rebel bases destroyed; Rebel's score = Empire bases destroyed
  const empireScore = rebelPlayer.destroyedBaseIds.length;
  const rebelScore = empirePlayer.destroyedBaseIds.length;

  const selectedAttackForBase = (() => {
    if (!isMyTurn) return 0;
    if (selectedAttackers.length === 0) return getReadyTotalAttack(gameState);
    let sum = 0;
    for (const uid of selectedAttackers) {
      const card =
        myPlayer.inPlay.find((c) => c.uid === uid) ??
        myPlayer.capitalShips.find((c) => c.uid === uid);
      if (card && !card.attacked) {
        sum += getEffectiveCardAttack(gameState, card, false);
      }
    }
    return sum + gameState.turnPool.bonusAttack;
  })();

  const selectedAttackForRow = (() => {
    if (!isMyTurn) return 0;
    if (selectedAttackers.length === 0) return getReadyUnitAttack(gameState, true);
    let sum = 0;
    for (const uid of selectedAttackers) {
      const card =
        myPlayer.inPlay.find((c) => c.uid === uid) ??
        myPlayer.capitalShips.find((c) => c.uid === uid);
      if (card && !card.attacked) {
        sum += getEffectiveCardAttack(gameState, card, true);
      }
    }
    return sum + gameState.turnPool.bonusAttack;
  })();

  const toggleSelectAttacker = (uid: string) => {
    if (!isMyTurn || gameState.prompt) return;
    setSelectedAttackers((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const selectAllAttackers = () => {
    if (!isMyTurn || gameState.prompt) return;
    const allReady = [...myPlayer.inPlay, ...myPlayer.capitalShips]
      .filter((c) => !c.attacked && getEffectiveCardAttack(gameState, c, false) > 0)
      .map((c) => c.uid);
    setSelectedAttackers(allReady);
  };

  const exiledTotal =
    gameState.exiled.length + (gameState.players[0].exile?.length ?? 0) + (gameState.players[1].exile?.length ?? 0);

  const myBaseAbility = isMyTurn
    ? getBaseAbilityAvailability(gameState)
    : { hasAbility: false, canUse: false, label: '' };
  const attackVerb = myId === 'empire' ? 'Bounty' : myId === 'rebel' ? 'Sabotage' : 'Defeat';
  const handCount = myPlayer.hand.length;

  const canBuyAnyRow =
    isMyTurn &&
    !gameState.prompt &&
    (gameState.galaxyRow.some((c) => canPurchaseGalaxyCard(gameState, c.uid)) ||
      canPurchaseOuterRimPilot(gameState));

  const canAttackAnyRow =
    isMyTurn &&
    !gameState.prompt &&
    gameState.galaxyRow.some((c) =>
      selectedAttackers.length === 0
        ? canAttackGalaxyCard(gameState, c.uid)
        : canAttackGalaxyCard(gameState, c.uid, selectedAttackers)
    );

  const canAttackOppBase =
    isMyTurn &&
    !gameState.prompt &&
    selectedAttackForBase > 0 &&
    oppPlayer.activeBase !== null &&
    oppPlayer.capitalShips.length === 0;

  const canAttackAnyShip =
    isMyTurn && !gameState.prompt && selectedAttackForBase > 0 && oppPlayer.capitalShips.length > 0;

  const oppBaseDef = oppPlayer.activeBase ? getBaseDef(oppPlayer.activeBase.defId) : null;
  const oppHothShieldActive = Boolean(
    oppBaseDef?.abilityId === 'hoth-shield' && !gameState.turnPool.baseAttackedThisTurn
  );

  const oppBaseDamagePreview = canAttackOppBase
    ? computeBaseDamagePreview(
        selectedAttackForBase,
        oppPlayer.capitalShips,
        oppPlayer.activeBase,
        gameState.turnPool.baseAttackedThisTurn
      )
    : undefined;

  const readyToEndTurn =
    isMyTurn &&
    !gameState.prompt &&
    handCount === 0 &&
    !canBuyAnyRow &&
    !canAttackAnyRow &&
    !canAttackOppBase &&
    !canAttackAnyShip;

  // Contextual Action Ribbon message
  const actionRibbonInfo: { badge: string; tone: 'gold' | 'combat' | 'action' | 'ready' | 'wait'; text: string } = (() => {
    if (setupAnim.isAnimating) {
      return {
        badge: `SETUP ${setupAnim.stepNumber}/${setupAnim.totalSteps}`,
        tone: 'gold',
        text: isTouch
          ? `${setupAnim.currentLabel} (tap Skip to start immediately)`
          : `${setupAnim.currentLabel} (Press Space or Skip to start immediately)`,
      };
    }
    if (gameState.winner) {
      return {
        badge: 'VICTORY',
        tone: 'gold',
        text: `${factionLong(seatFaction(gameState, gameState.winner))} has claimed victory!`,
      };
    }
    if (gameState.prompt) {
      const promptOwner = getPlayer(gameState, gameState.prompt.faction);
      if (promptOwner.isAI || !canActNow) {
        return {
          badge: promptOwner.isAI ? 'AI TURN' : 'WAITING',
          tone: 'wait',
          text: promptOwner.isAI
            ? `${promptOwner.name} is resolving tactical orders…`
            : `Waiting for ${promptOwner.name} to resolve a card effect…`,
        };
      }
      return {
        badge: 'RESOLVE',
        tone: 'gold',
        text: getPromptSummary(gameState.prompt),
      };
    }
    if (!isMyTurn) {
      return {
        badge: activePlayer.isAI ? 'AI TURN' : 'WAITING',
        tone: 'wait',
        text: activePlayer.isAI
          ? `${activePlayer.name} is executing tactical maneuvers…`
          : `Waiting for ${activePlayer.name} to complete their turn…`,
      };
    }
    if (handCount > 0) {
      return {
        badge: 'PLAY CARDS',
        tone: 'action',
        text: isTouch
          ? canPlayAnySimple
            ? `Tap a card in your hand to play it (${handCount} in hand), or tap Play All.`
            : `Tap a card in your hand to play it (${handCount} in hand).`
          : canPlayAnySimple
          ? `Click cards in your hand to deploy them (${handCount} in hand), or press A to Play All.`
          : `Click cards in your hand to deploy them (${handCount} in hand).`,
      };
    }
    const hints: string[] = [];
    if (canBuyAnyRow) {
      hints.push(`Buy glowing Galaxy Row cards (${gameState.turnPool.resources} Res)`);
    }
    if (canAttackAnyRow) {
      hints.push(`${attackVerb} pulsing row targets (${selectedAttackForRow} Atk)`);
    }
    if (canAttackAnyShip) {
      hints.push(`Strike enemy Capital Ships first (${selectedAttackForBase} Atk · no spillover)`);
    } else if (canAttackOppBase) {
      hints.push(`Attack ${oppBaseDef?.name ?? 'Enemy Base'} (${selectedAttackForBase} Atk)`);
    }
    if (hints.length > 0) {
      return {
        badge: canAttackOppBase || canAttackAnyShip || canAttackAnyRow ? 'ENGAGE' : 'MARKET',
        tone: canAttackOppBase || canAttackAnyShip || canAttackAnyRow ? 'combat' : 'action',
        text: hints.join(' · '),
      };
    }
    return {
      badge: 'END TURN',
      tone: 'ready',
      text: `All actions spent — ${isTouch ? 'tap' : 'click'} End Turn to discard and draw 5 fresh cards.`,
    };
  })();

  const topDiscard =
    myPlayer.discard.length > 0 ? myPlayer.discard[myPlayer.discard.length - 1] : null;
  const topDiscardDef = topDiscard ? getCardDef(topDiscard.defId) : null;
  const showDiscardImg = Boolean(
    topDiscardDef?.imageUrl && failedDiscardUrl !== topDiscardDef.imageUrl
  );

  const oppTopDiscard =
    oppPlayer.discard.length > 0 ? oppPlayer.discard[oppPlayer.discard.length - 1] : null;
  const oppTopDiscardDef = oppTopDiscard ? getCardDef(oppTopDiscard.defId) : null;
  const showOppDiscardImg = Boolean(
    oppTopDiscardDef?.imageUrl && failedOppDiscardUrl !== oppTopDiscardDef.imageUrl
  );

  const filteredLog =
    logFilter === 'all'
      ? gameState.log
      : gameState.log.filter((entry) => entry.category === logFilter);

  return (
    <div
      className="app-shell sw-table-shell"
      style={{ ['--sw-tabletop-bg' as string]: `url(${SWDB_CUTOUT_ASSETS.tabletopBg})` }}
    >
      <SetupStageToast setup={setupAnim} />

      {/* === SLIM SPIRIT-ISLAND-STYLE TOP FLOW BAR === */}
      <header className="top-bar sw-flow-bar">
        <div className="sw-flow-left">
          <span className="sw-brand-title">STAR WARS: DBG</span>
          <span className="turn-badge sw-turn-pill">T{gameState.turn}</span>
          <span className={`sw-active-pill is-${gameState.activeFaction}`}>
            <FactionEmblem affiliation={seatFaction(gameState, gameState.activeFaction)} size={13} />
            <span className="sw-active-name">{activePlayer.name}</span>
            {activePlayer.isAI && <span className="sw-ai-dots">AI</span>}
          </span>
        </div>

        <div className={`sw-flow-center ${setupAnim.waveClass('tracks', 'slide')}`}>
          <CompactForceMeter
            forceTrack={gameState.forceTrack}
            activeFaction={gameState.activeFaction}
            leftId={empireId}
            rightId={rebelId}
            onInspectForce={() => openGuide('keywords')}
          />

          <div
            className="sw-score-pips-bar"
            title={`Destroyed Bases Score — First to ${basesToWin} wins`}
          >
            <div className="sw-score-side is-empire">
              <FactionEmblem affiliation={empireId} size={12} />
              <div className="sw-score-pips">
                {Array.from({ length: basesToWin }).map((_, i) => (
                  <span
                    key={i}
                    className={`sw-score-pip is-empire ${i < empireScore ? 'scored' : ''}`}
                  />
                ))}
              </div>
              <strong>
                {empireScore}/{basesToWin}
              </strong>
            </div>
            <span className="sw-score-divider" aria-hidden="true">
              vs
            </span>
            <div className="sw-score-side is-rebel">
              <strong>
                {rebelScore}/{basesToWin}
              </strong>
              <div className="sw-score-pips">
                {Array.from({ length: basesToWin }).map((_, i) => (
                  <span
                    key={i}
                    className={`sw-score-pip is-rebel ${i < rebelScore ? 'scored' : ''}`}
                  />
                ))}
              </div>
              <FactionEmblem affiliation={rebelId} size={12} />
            </div>
          </div>
        </div>

        <div className="sw-flow-right">
          <button
            type="button"
            className={`sw-log-toggle-btn ${showChronicleDrawer ? 'active' : ''}`}
            onClick={() => setShowChronicleDrawer((v) => !v)}
            title="Toggle Galactic Battle Log"
            aria-label={`Toggle Battle Log (${gameState.log.length} entries)`}
          >
            <ScrollText size={14} />
            <span className="sw-log-toggle-label">Log</span>
            <span className="sw-log-count-badge">{gameState.log.length}</span>
          </button>

          <GameMenu
            theme="galactic"
            seed={gameState.seed}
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
                          onClick={() => lan.claimSeat('empire')}
                        >
                          Claim {factionPlural(empireId)}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => lan.claimSeat('rebel')}
                        >
                          Claim {factionPlural(rebelId)}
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
              // A key cheat sheet is no use on a touch-only device (the ? key still opens it).
              ...(!isTouch
                ? [
                    {
                      id: 'hotkeys',
                      label: 'Keyboard Hotkeys',
                      icon: <Keyboard size={15} />,
                      badge: '?',
                      onClick: () => setShowHotkeysModal(true),
                    },
                  ]
                : []),
              {
                id: 'guide',
                label: 'Card, Base & Rules Guide',
                icon: <BookOpen size={15} />,
                onClick: () => openGuide('rules'),
              },
              {
                id: 'chronicle',
                label: showChronicleDrawer ? 'Hide Battle Log' : 'Open Battle Log',
                icon: <ScrollText size={15} />,
                badge: String(gameState.log.length),
                onClick: () => setShowChronicleDrawer((v) => !v),
              },
              ...(!isLan
                ? [
                    {
                      id: 'undo',
                      label: 'Undo turn action',
                      icon: <Undo2 size={15} />,
                      disabled: undoStack.length === 0 || !isMyTurn,
                      onClick: handleUndo,
                    },
                  ]
                : []),
            ]}
            onNewGame={handleBackToSetup}
            newGameLabel={isLan ? 'Leave room' : 'New game'}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      {/* === CONTEXTUAL ACTION RIBBON === */}
      <div className={`sw-action-ribbon tone-${actionRibbonInfo.tone}`}>
        <div className="sw-ribbon-left">
          <span className={`sw-ribbon-badge tone-${actionRibbonInfo.tone}`}>
            {actionRibbonInfo.badge}
          </span>
          <span className="sw-ribbon-text">{actionRibbonInfo.text}</span>
          {combatFeedback && (
            <span key={combatFeedback.id} className={`sw-combat-toast tone-${combatFeedback.tone}`}>
              {combatFeedback.text}
            </span>
          )}
        </div>

        <div className="sw-ribbon-right">
          {selectedAttackers.length > 0 && isMyTurn && (
            <button
              type="button"
              className="btn btn-ghost btn-sm sw-ribbon-clear-btn"
              onClick={() => setSelectedAttackers([])}
              title="Clear manual attacker selection (Esc)"
            >
              <X size={12} /> {selectedAttackers.length} Committed ({selectedAttackForBase} Atk)
            </button>
          )}
          <button
            type="button"
            className="btn btn-accent btn-sm sw-ribbon-play-btn"
            disabled={!canPlayAnySimple}
            onClick={() => commitMove((s) => playAllSimpleCards(s))}
            title="Play all non-choice cards in hand (Hotkey: P)"
          >
            <Flame size={13} /> Play All Cards <kbd className="sw-kbd">A</kbd>
          </button>
          <button
            type="button"
            className={`btn btn-primary btn-sm sw-ribbon-end-btn ${readyToEndTurn ? 'is-ready-pulse' : ''}`}
            disabled={!isMyTurn || Boolean(gameState.prompt)}
            onClick={() => {
              setSelectedAttackers([]);
              commitMove((s) => endTurn(s), false);
            }}
          >
            End Turn →
          </button>
        </div>
      </div>

      {/* === BOARD-FIRST FULL-WIDTH GALACTIC ARENA === */}
      <div className="sw-arena-shell">
        <main className="sw-board-column">
          {/* 1. OPPONENT BASE + DEFENDING CAPITAL SHIPS */}
          <section className="sw-zone sw-zone-opponent">
            <div className="sw-zone-row">
              <div
                className={setupAnim.waveClass('bases', 'drop')}
                style={setupAnim.itemStyle('bases', 0, 140)}
              >
                <BaseCardView
                  baseState={oppPlayer.activeBase}
                  faction={oppId}
                  playerName={oppPlayer.name}
                  destroyedCount={oppPlayer.destroyedBaseIds.length}
                  basesToWin={basesToWin}
                  isOpponent
                  canAttackBase={canAttackOppBase}
                  attackPreview={selectedAttackForBase}
                  damagePreviewLabel={oppBaseDamagePreview}
                  shipsBlocking={oppPlayer.capitalShips.length}
                  hothShieldActive={oppHothShieldActive}
                  hitFlash={combatFeedback?.targetKey === 'opp-base'}
                  onAttackBase={() => {
                    const preview = oppBaseDamagePreview ?? `${selectedAttackForBase} Atk`;
                    commitMove((s) =>
                      attackOpponent(s, selectedAttackers.length > 0 ? selectedAttackers : undefined)
                    );
                    setSelectedAttackers([]);
                    triggerCombatFeedback(
                      `Assault on ${oppBaseDef?.name ?? 'Enemy Base'}: ${preview}`,
                      'combat',
                      'opp-base'
                    );
                  }}
                  onExpandBase={(def) => openInspector({ kind: 'base', def })}
                />
              </div>

              <div className="sw-ships-strip">
                <div className="sw-strip-header">
                  <span>
                    <Shield size={12} /> Enemy Fleet &amp; Played ({oppPlayer.capitalShips.length}{' '}
                    {oppPlayer.capitalShips.length === 1 ? 'Ship' : 'Ships'}
                    {oppPlayer.inPlay.length > 0 ? ` · ${oppPlayer.inPlay.length} Played` : ''})
                    {oppPlayer.capitalShips.length > 0 && canAttackAnyShip && (
                      <em className="sw-strip-target-hint"> · {isTouch ? 'Tap' : 'Click'} a ship to attack (no spillover)</em>
                    )}
                  </span>
                </div>
                {oppPlayer.capitalShips.length === 0 && oppPlayer.inPlay.length === 0 ? (
                  <div className="sw-empty-slot sw-empty-slot-compact">
                    No enemy Capital Ships defending — enemy Base is open to direct assault.
                  </div>
                ) : (
                  <div className="sw-cards-row">
                    {oppPlayer.capitalShips.map((ship) => {
                      const shipDef = getCardDef(ship.defId);
                      const canHit = isMyTurn && !gameState.prompt && selectedAttackForBase > 0;
                      const preview = canHit
                        ? computeShipDamagePreview(
                            ship,
                            selectedAttackForBase,
                            selectedAttackers.length > 0
                          )
                        : undefined;
                      return (
                        <DeckCardView
                          key={ship.uid}
                          instance={ship}
                          variant="enemy-ship"
                          effectiveAttack={getEffectiveCardAttack(gameState, ship, false, oppFaction)}
                          canAttackShip={canHit}
                          damagePreview={preview}
                          hitFlash={combatFeedback?.targetKey === ship.uid}
                          onClick={
                            canHit
                              ? () => {
                                  commitMove((s) =>
                                    attackOpponent(
                                      s,
                                      selectedAttackers.length > 0 ? selectedAttackers : undefined,
                                      ship.uid
                                    )
                                  );
                                  setSelectedAttackers([]);
                                  triggerCombatFeedback(
                                    `Struck ${shipDef.name}: ${preview ?? `${selectedAttackForBase} Atk`}`,
                                    'combat',
                                    ship.uid
                                  );
                                }
                              : undefined
                          }
                          onExpand={(def, inst) => openInspector({ kind: 'card', def, instance: inst })}
                        />
                      );
                    })}
                    {oppPlayer.inPlay.map((unit) => (
                      <DeckCardView
                        key={unit.uid}
                        instance={unit}
                        variant="play"
                        effectiveAttack={getEffectiveCardAttack(gameState, unit, false, oppFaction)}
                        onExpand={(def, inst) => openInspector({ kind: 'card', def, instance: inst })}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Visible Opponent Card Zones: Hand backs, Deck stack, clickable Discard pile */}
              <div className="sw-opp-piles" aria-label={`${oppPlayer.name} cards`}>
                {/* Opponent Hand (Face-Down Fan) */}
                <div
                  className={`sw-opp-pile sw-opp-hand-pile sw-aff-${oppFaction}`}
                  title={`${oppPlayer.name} has ${oppPlayer.hand.length} card${oppPlayer.hand.length === 1 ? '' : 's'} in hand (hidden)`}
                >
                  <div className="sw-opp-hand-fan-mini" aria-hidden="true">
                    {oppPlayer.hand.length === 0 ? (
                      <div className="sw-opp-card-empty">0</div>
                    ) : (
                      Array.from({ length: Math.min(oppPlayer.hand.length, 6) }).map((_, i, arr) => {
                        const mid = (arr.length - 1) / 2;
                        const offset = i - mid;
                        return (
                          <span
                            key={i}
                            className={`sw-opp-mini-back sw-aff-${oppFaction}`}
                            style={{
                              transform: `translateX(${offset * 8}px) rotate(${offset * 6}deg)`,
                              zIndex: i + 1,
                            }}
                          >
                            <img
                              src={SWDB_CUTOUT_ASSETS.cardBacks.galaxy}
                              alt=""
                              draggable={false}
                              className="sw-card-back-img"
                            />
                          </span>
                        );
                      })
                    )}
                  </div>
                  <span className="sw-opp-pile-pill">
                    Hand <strong>{oppPlayer.hand.length}</strong>
                  </span>
                </div>

                {/* Opponent Draw Deck */}
                <div
                  className={`sw-opp-pile sw-opp-deck-pile sw-aff-${oppFaction} ${
                    oppPlayer.deck.length === 0
                      ? 'is-empty'
                      : oppPlayer.deck.length > 4
                      ? 'is-thick'
                      : oppPlayer.deck.length > 1
                      ? 'is-layered'
                      : ''
                  }`}
                  title={`${oppPlayer.name} Draw Deck: ${oppPlayer.deck.length} card${oppPlayer.deck.length === 1 ? '' : 's'} remaining`}
                >
                  <div className="sw-opp-card-frame sw-card-back">
                    {oppPlayer.deck.length > 0 ? (
                      <img
                        src={SWDB_CUTOUT_ASSETS.cardBacks.galaxy}
                        alt={`${oppPlayer.name} Draw Deck`}
                        draggable={false}
                        className="sw-card-back-img"
                      />
                    ) : (
                      <span className="sw-opp-card-empty">0</span>
                    )}
                  </div>
                  <span className="sw-opp-pile-pill">
                    Deck <strong>{oppPlayer.deck.length}</strong>
                  </span>
                </div>

                {/* Opponent Discard Pile (Public — Click to Inspect) */}
                <button
                  type="button"
                  className={`sw-opp-pile sw-opp-discard-pile sw-aff-${oppFaction} ${
                    oppPlayer.discard.length === 0
                      ? 'is-empty'
                      : oppPlayer.discard.length > 4
                      ? 'is-thick'
                      : oppPlayer.discard.length > 1
                      ? 'is-layered'
                      : ''
                  }`}
                  onClick={() => setPileView('opp-discard')}
                  title={`${oppPlayer.name} Discard Pile (${oppPlayer.discard.length} cards)${
                    oppTopDiscardDef ? ` — Top: ${oppTopDiscardDef.name}` : ''
                  } — Click to inspect`}
                >
                  <div className="sw-opp-card-frame">
                    {showOppDiscardImg && oppTopDiscardDef?.imageUrl ? (
                      <img
                        src={oppTopDiscardDef.imageUrl}
                        alt={oppTopDiscardDef.name}
                        draggable={false}
                        onError={() => setFailedOppDiscardUrl(oppTopDiscardDef.imageUrl ?? null)}
                        className="sw-pile-top-img"
                      />
                    ) : oppTopDiscardDef ? (
                      <div className="sw-pile-fallback">
                        <FactionEmblem affiliation={oppTopDiscardDef.affiliation} size={14} />
                      </div>
                    ) : (
                      <div className="sw-pile-empty-face">
                        <Eye size={12} />
                        <span>0</span>
                      </div>
                    )}
                  </div>
                  <span className="sw-opp-pile-pill is-clickable">
                    Discard <strong>{oppPlayer.discard.length}</strong>
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* 2. GALAXY ROW + OUTER RIM PILOTS */}
          <section className="sw-zone sw-zone-galaxy">
            <div className="sw-strip-header">
              <span className="sw-galaxy-title">
                <Sparkles size={13} /> GALAXY ROW ({gameState.galaxyRow.length}/6)
                <small className="sw-galaxy-meta">
                  Deck: {gameState.galaxyDeck.length} ·{' '}
                  <button
                    type="button"
                    className="sw-pile-link"
                    onClick={() => setPileView('galaxy-discard')}
                  >
                    Discard: {gameState.galaxyDiscard.length}
                  </button>{' '}
                  ·{' '}
                  <button type="button" className="sw-pile-link" onClick={() => setPileView('exiled')}>
                    Exiled: {exiledTotal}
                  </button>
                </small>
              </span>
              <div className="sw-galaxy-buffs">
                {gameState.turnPool.nextBuyToHand && (
                  <span className="sw-buff-pill">Next buy → Hand!</span>
                )}
                {gameState.turnPool.nextBuyToTop && (
                  <span className="sw-buff-pill">Next buy → Top of Deck!</span>
                )}
                {(gameState.turnPool.nextDroidToTop ?? 0) > 0 && (
                  <span className="sw-buff-pill">Next Droid → Top of Deck</span>
                )}
                {(gameState.turnPool.nextBhTrooperToHand ?? 0) > 0 && (
                  <span className="sw-buff-pill">Next Bounty Hunter/Trooper → Hand</span>
                )}
                {(gameState.turnPool.nextNeutralDiscount ?? 0) > 0 && (
                  <span className="sw-buff-pill">
                    Next neutral −{gameState.turnPool.nextNeutralDiscount} Res
                  </span>
                )}
                {(gameState.turnPool.nuteReplace ?? 0) > 0 && (
                  <span className="sw-buff-pill">Nute Gunray: replace from exile</span>
                )}
              </div>
            </div>

            <div className="sw-galaxy-grid">
              {gameState.galaxyRow.map((card, rowIdx) => {
                const def = getCardDef(card.defId);
                const effCost = getEffectivePurchaseCost(gameState, card.defId);
                const isBuyableFaction = canSeatBuyAffiliation(gameState, myFaction, def.affiliation);
                const isAttackableFaction = isMyTurn
                  ? canTargetGalaxyCardAffiliation(gameState, def)
                  : def.type !== 'capital-ship' && isEnemyAffiliation(gameState, myFaction, def.affiliation);
                const shipAttack = isMyTurn ? getRowShipAttack(gameState, card.uid) : null;
                const canPayOff = isMyTurn && canPayOffNeutral(gameState, card.uid);
                const canBuy = isMyTurn && canPurchaseGalaxyCard(gameState, card.uid);
                const canAtk =
                  isMyTurn &&
                  isAttackableFaction &&
                  (selectedAttackers.length === 0
                    ? canAttackGalaxyCard(gameState, card.uid)
                    : canAttackGalaxyCard(gameState, card.uid, selectedAttackers));

                return (
                  <div
                    key={card.uid}
                    className={`sw-galaxy-slot ${setupAnim.waveClass('galaxy', 'deal')}`}
                    style={setupAnim.itemStyle('galaxy', rowIdx, 75)}
                  >
                    <DeckCardView
                      instance={card}
                      variant="galaxy"
                      effectiveCost={effCost}
                      canBuy={canBuy}
                      canAttackRow={canAtk}
                      attackVerb={attackVerb}
                      onBuy={
                        isBuyableFaction
                          ? () => {
                              commitMove((s) => purchaseGalaxyCard(s, card.uid), false);
                              triggerCombatFeedback(`Acquired ${def.name} (${effCost} Res)`, 'buy');
                            }
                          : undefined
                      }
                      onAttackRow={
                        isAttackableFaction
                          ? () => {
                              commitMove(
                                (s) =>
                                  attackGalaxyCard(
                                    s,
                                    card.uid,
                                    selectedAttackers.length > 0 ? selectedAttackers : undefined
                                  ),
                                false
                              );
                              setSelectedAttackers([]);
                              triggerCombatFeedback(
                                `${attackVerb}: ${def.name}${def.reward ? ` → ${def.reward.summary}` : ''}`,
                                'combat'
                              );
                            }
                          : undefined
                      }
                      onExpand={(d, inst) => openInspector({ kind: 'card', def: d, instance: inst })}
                    />
                    {(shipAttack || canPayOff) && (
                      <div className="sw-row-extra-actions">
                        {shipAttack && (
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost sw-row-extra-btn"
                            disabled={!shipAttack.canAttack}
                            title={shipAttack.reason ?? `Attack with ${shipAttack.attack} vs ${shipAttack.hp} HP`}
                            onClick={() => {
                              commitMove((s) => attackGalaxyShip(s, card.uid), false);
                              setSelectedAttackers([]);
                              triggerCombatFeedback(`Attacked ${def.name}`, 'combat');
                            }}
                          >
                            {shipAttack.mode === 'trask' ? 'Trask attack' : 'Hijack'}
                            {shipAttack.canAttack ? ` (${shipAttack.attack})` : `: needs ${shipAttack.hp} Atk`}
                          </button>
                        )}
                        {canPayOff && (
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost sw-row-extra-btn"
                            title={`Pay ${def.cost} Res to put ${def.name} in the galaxy discard`}
                            onClick={() => commitMove((s) => payOffNeutral(s, card.uid), false)}
                          >
                            Pay off {def.cost}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Outer Rim Pilot Reserve Stack */}
              <div
                className={`sw-pilot-stack-wrap sw-galaxy-slot ${setupAnim.waveClass('tracks', 'slide')}`}
                style={setupAnim.itemStyle('tracks', 1, 90)}
              >
                <DeckCardView
                  def={getCardDef(gameState.outerRimPilots[0]?.defId ?? (gameState.settings.edition === 'cw' ? 'cwn-outer-rim-pilot' : 'neu-outer-rim-pilot'))}
                  variant="galaxy"
                  canBuy={isMyTurn && canPurchaseOuterRimPilot(gameState)}
                  onBuy={() => {
                    commitMove((s) => purchaseOuterRimPilot(s));
                    triggerCombatFeedback('Acquired Outer Rim Pilot (2 Res)', 'buy');
                  }}
                  onExpand={(d) => openInspector({ kind: 'card', def: d })}
                />
                <span className="sw-pilot-remaining-badge" title={`${gameState.outerRimPilots.length} Outer Rim Pilots remaining`}>
                  Reserve ×{gameState.outerRimPilots.length}
                </span>
              </div>
            </div>
          </section>

          {/* 3. UNIFIED PLAY AREA + FLOATING HAND OVERLAY */}
          <section className={`sw-zone sw-zone-self sw-unified-play-zone is-${myFaction}${handTucked ? ' is-hand-tucked' : ''}`}>
            <div className="sw-dock-bar">
              <div className="sw-pool-meters">
                <div className="sw-meter sw-meter-res">
                  <img
                    src={resourceTokenFor(gameState.activeFaction === myFaction ? gameState.turnPool.resources : 0)}
                    alt=""
                    className="sw-token-sprite"
                  />
                  <span>Resources</span>
                  <strong>{gameState.activeFaction === myFaction ? gameState.turnPool.resources : 0}</strong>
                </div>
                <div className="sw-meter sw-meter-atk">
                  <img
                    src={damageTokenFor(isMyTurn ? selectedAttackForBase : 0)}
                    alt=""
                    className="sw-token-sprite"
                  />
                  <span>Ready Attack</span>
                  <strong>{isMyTurn ? selectedAttackForBase : 0}</strong>
                </div>
                <div className="sw-meter sw-meter-row">
                  <Crosshair size={15} />
                  <span>Row Attack</span>
                  <strong>{isMyTurn ? selectedAttackForRow : 0}</strong>
                </div>
                <div className={`sw-meter sw-meter-force ${hasForce(gameState, myFaction) ? 'active' : ''}`}>
                  <img
                    src={SWDB_CUTOUT_ASSETS.tokens.forceMarker}
                    alt=""
                    className="sw-token-sprite"
                  />
                  <span>{hasForce(gameState, myFaction) ? 'Force With You' : 'No Force'}</span>
                </div>
              </div>

              <div className="sw-dock-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm sw-hand-toggle-btn"
                  onClick={() => setHandTucked((v) => !v)}
                  title={handTucked ? 'Raise floating hand above play area' : 'Lower hand to clear played cards'}
                >
                  <Layers size={12} /> Hand <strong>{handCount}</strong> {handTucked ? '▲' : '▼'}
                </button>
                <button
                  type="button"
                  className="btn btn-accent btn-sm"
                  disabled={!canPlayAnySimple}
                  onClick={() => commitMove((s) => playAllSimpleCards(s))}
                  title="Play all simple cards (Hotkey: A)"
                >
                  <Flame size={13} /> Play All
                </button>
                <button
                  type="button"
                  className={`btn btn-primary btn-sm ${readyToEndTurn ? 'is-ready-pulse' : ''}`}
                  disabled={!isMyTurn || Boolean(gameState.prompt)}
                  onClick={() => {
                    setSelectedAttackers([]);
                    commitMove((s) => endTurn(s), false);
                  }}
                >
                  End Turn →
                </button>
              </div>
            </div>

            <div className="sw-zone-row">
              <div
                className={setupAnim.waveClass('bases', 'drop')}
                style={setupAnim.itemStyle('bases', 1, 140)}
              >
                <BaseCardView
                  baseState={myPlayer.activeBase}
                  faction={myId}
                  playerName={myPlayer.name}
                  destroyedCount={myPlayer.destroyedBaseIds.length}
                  basesToWin={basesToWin}
                  isOpponent={false}
                  hothShieldActive={Boolean(
                    myPlayer.activeBase &&
                      getBaseDef(myPlayer.activeBase.defId).abilityId === 'hoth-shield'
                  )}
                  abilityLabel={myBaseAbility.hasAbility ? myBaseAbility.label : undefined}
                  abilityEnabled={myBaseAbility.canUse}
                  abilityReason={myBaseAbility.reason}
                  showAbilityReason={isTouch}
                  onActivateBase={() => commitMove((s) => activateBaseAbility(s))}
                  onExpandBase={(def) => openInspector({ kind: 'base', def })}
                />
              </div>

              <div className="sw-play-area">
                <div className="sw-strip-header">
                  <span>
                    <Swords size={12} /> Deployed Fleet &amp; Units (
                    {myPlayer.capitalShips.length}{' '}
                    {myPlayer.capitalShips.length === 1 ? 'Ship' : 'Ships'} · {myPlayer.inPlay.length}{' '}
                    {myPlayer.inPlay.length === 1 ? 'Unit' : 'Units'})
                  </span>
                  {isMyTurn && (myPlayer.inPlay.length > 0 || myPlayer.capitalShips.length > 0) && (
                    <div className="sw-attacker-helpers">
                      <span className="sw-helper-hint">
                        {selectedAttackers.length > 0
                          ? `${selectedAttackers.length} selected (${selectedAttackForBase} Atk)`
                          : isTouch
                          ? 'Tap cards to pick attackers, or tap a glowing target'
                          : 'Click cards to cherry-pick attackers, or click any glowing target'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={
                          selectedAttackers.length > 0
                            ? () => setSelectedAttackers([])
                            : selectAllAttackers
                        }
                      >
                        {selectedAttackers.length > 0 ? 'Clear' : 'Select All'}
                      </button>
                    </div>
                  )}
                </div>

                {myPlayer.capitalShips.length === 0 && myPlayer.inPlay.length === 0 ? (
                  <div className="sw-empty-slot">
                    Play cards from your floating hand below to generate Resources, Force, and Attack.
                  </div>
                ) : (
                  <div className="sw-cards-row">
                    {myPlayer.capitalShips.map((ship) => {
                      const avail = isMyTurn
                        ? getCardAbilityAvailability(gameState, ship)
                        : { hasAbility: false, canUse: false, label: '' };
                      const effAtk = getEffectiveCardAttack(gameState, ship, false, myFaction);
                      return (
                        <DeckCardView
                          key={ship.uid}
                          instance={ship}
                          variant="ship"
                          effectiveAttack={effAtk}
                          selected={selectedAttackers.includes(ship.uid)}
                          abilityLabel={avail.hasAbility ? avail.label : undefined}
                          abilityEnabled={avail.canUse}
                          abilityReason={avail.reason}
                          showAbilityReason={isTouch}
                          onClick={
                            isMyTurn && !ship.attacked && effAtk > 0
                              ? () => toggleSelectAttacker(ship.uid)
                              : undefined
                          }
                          onActivateAbility={
                            avail.hasAbility
                              ? () => commitMove((s) => activateCardAbility(s, ship.uid))
                              : undefined
                          }
                          onExpand={(d, inst) => openInspector({ kind: 'card', def: d, instance: inst })}
                        />
                      );
                    })}

                    {myPlayer.inPlay.map((unit) => {
                      const avail = isMyTurn
                        ? getCardAbilityAvailability(gameState, unit)
                        : { hasAbility: false, canUse: false, label: '' };
                      const effAtk = getEffectiveCardAttack(gameState, unit, false, myFaction);
                      return (
                        <DeckCardView
                          key={unit.uid}
                          instance={unit}
                          variant="play"
                          effectiveAttack={effAtk}
                          selected={selectedAttackers.includes(unit.uid)}
                          abilityLabel={avail.hasAbility ? avail.label : undefined}
                          abilityEnabled={avail.canUse}
                          abilityReason={avail.reason}
                          showAbilityReason={isTouch}
                          onClick={
                            isMyTurn && !unit.attacked && effAtk > 0
                              ? () => toggleSelectAttacker(unit.uid)
                              : undefined
                          }
                          onActivateAbility={
                            avail.hasAbility
                              ? () => commitMove((s) => activateCardAbility(s, unit.uid))
                              : undefined
                          }
                          onExpand={(d, inst) => openInspector({ kind: 'card', def: d, instance: inst })}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* FLOATING FANNED HAND hovering over bottom of Play Area */}
            <div className={`sw-hand-floating-overlay is-${myFaction}${handTucked ? ' is-tucked' : ''}${handCount === 0 ? ' is-empty-hand' : ''}`}>
              <div className="sw-hand-stage">
              {/* Left Flanking Stack: Draw Deck */}
              <button
                type="button"
                className={`sw-pile-stack sw-pile-deck sw-aff-${myFaction} ${setupAnim.waveClass('tracks', 'slide')} ${
                  myPlayer.deck.length === 0
                    ? 'is-empty'
                    : myPlayer.deck.length > 4
                    ? 'is-thick'
                    : myPlayer.deck.length > 1
                    ? 'is-layered'
                    : ''
                }`}
                style={setupAnim.itemStyle('tracks', 2, 80)}
                onClick={() => setPileView('my-deck')}
                title={`Draw Deck (${myPlayer.deck.length} cards) — click to inspect`}
              >
                <div className="sw-pile-card-frame sw-card-back">
                  {myPlayer.deck.length > 0 ? (
                    <img
                      src={SWDB_CUTOUT_ASSETS.cardBacks.galaxy}
                      alt="Draw Deck"
                      draggable={false}
                      className="sw-card-back-img"
                    />
                  ) : (
                    <div className="sw-pile-empty-face">
                      <Layers size={15} />
                      <span>Empty</span>
                    </div>
                  )}
                </div>
                <span className="sw-pile-label">
                  Deck <strong>{myPlayer.deck.length}</strong>
                </span>
              </button>

              {/* Center: Rock-Steady Hand Row (shared hub CardHandFan) */}
              <CardHandFan
                className={`sw-hand-fan ${handCount === 0 ? 'is-empty' : ''}`}
                items={myPlayer.hand}
                getKey={(card) => card.uid}
                mobileLayout="scroll"
                ariaLabel="Your hand"
                maxStepDeg={0}
                maxHalfSpreadDeg={0}
                arcDepth={0}
                maxDropPx={0}
                isSelected={(card) =>
                  helpOpen && helpTarget?.kind === 'card' && helpTarget.instance?.uid === card.uid
                }
                isPlayable={() => isMyTurn && !gameState.prompt}
                isDim={() => !(isMyTurn && !gameState.prompt)}
                getSlotClassName={(card) => {
                  const def = getCardDef(card.defId);
                  return [
                    'sw-fan-slot',
                    def.type === 'capital-ship' ? 'is-ship' : 'is-unit',
                    setupAnim.waveClass('hand', 'deal'),
                  ]
                    .filter(Boolean)
                    .join(' ');
                }}
                getSlotStyle={(_, idx) => setupAnim.itemStyle('hand', idx, 70)}
                getCardClassName={(card) => {
                  const def = getCardDef(card.defId);
                  const isPlayable = isMyTurn && !gameState.prompt;
                  return [
                    'sw-fan-card',
                    `sw-aff-${def.affiliation}`,
                    def.type === 'capital-ship' ? 'is-ship' : 'is-unit',
                    isPlayable ? 'playable' : 'dim',
                  ].join(' ');
                }}
                empty={
                  <div className="sw-hand-empty-pill">
                    {isMyTurn
                      ? `Hand empty — finish purchases or attacks, then ${isTouch ? 'tap' : 'click'} End Turn.`
                      : 'Waiting for opponent…'}
                  </div>
                }
                renderItem={(card) => {
                  const isPlayable = isMyTurn && !gameState.prompt;
                  return (
                    <DeckCardView
                      instance={card}
                      variant="hand"
                      dimmed={!isPlayable}
                      onClick={
                        isPlayable ? () => commitMove((s) => playCard(s, card.uid)) : undefined
                      }
                      onExpand={(d, inst) => openInspector({ kind: 'card', def: d, instance: inst })}
                    />
                  );
                }}
              />

              {/* Right Flanking Stack: Discard Pile */}
              <button
                type="button"
                className={`sw-pile-stack sw-pile-discard sw-aff-${myFaction} ${setupAnim.waveClass('tracks', 'slide')} ${
                  myPlayer.discard.length === 0
                    ? 'is-empty'
                    : myPlayer.discard.length > 4
                    ? 'is-thick'
                    : myPlayer.discard.length > 1
                    ? 'is-layered'
                    : ''
                }`}
                onClick={() => setPileView('my-discard')}
                title={`Discard Pile (${myPlayer.discard.length} cards)${
                  topDiscardDef ? ` — Top: ${topDiscardDef.name}` : ''
                } — click to inspect`}
              >
                <div className="sw-pile-card-frame">
                  {showDiscardImg && topDiscardDef?.imageUrl ? (
                    <img
                      src={topDiscardDef.imageUrl}
                      alt={topDiscardDef.name}
                      draggable={false}
                      onError={() => setFailedDiscardUrl(topDiscardDef.imageUrl ?? null)}
                      className="sw-pile-top-img"
                    />
                  ) : topDiscardDef ? (
                    <div className="sw-pile-fallback">
                      <FactionEmblem affiliation={topDiscardDef.affiliation} size={18} />
                      <span>{topDiscardDef.name}</span>
                    </div>
                  ) : (
                    <div className="sw-pile-empty-face">
                      <Eye size={15} />
                      <span>Empty</span>
                    </div>
                  )}
                </div>
                <span className="sw-pile-label">
                  Discard <strong>{myPlayer.discard.length}</strong>
                </span>
              </button>
            </div>
            </div>
          </section>
        </main>
      </div>

      {/* === CARD ACTION SPOTLIGHT ANIMATION (Play / Attack / Discard / Base Trigger) === */}
      {activeSpotlight && !showChronicleDrawer && (
        <div
          key={activeSpotlight.id}
          className={`sw-action-spotlight is-${activeSpotlight.kind} sw-aff-${activeSpotlight.faction}`}
          role="status"
          aria-live="polite"
        >
          {(activeSpotlight.cardDefId || activeSpotlight.baseDefId) && (
            <div className={`sw-spotlight-art-wrap ${activeSpotlight.baseDefId ? 'is-base' : ''}`}>
              <img
                src={
                  activeSpotlight.cardDefId
                    ? cardImageUrl(activeSpotlight.cardDefId)
                    : baseImageUrl(activeSpotlight.baseDefId!)
                }
                alt={activeSpotlight.title}
                className="sw-spotlight-img"
              />
            </div>
          )}
          <div className="sw-spotlight-copy">
            <span className="sw-spotlight-tag">
              {activeSpotlight.kind === 'discard'
                ? 'DISCARD'
                : activeSpotlight.kind === 'base-trigger'
                ? 'BASE EFFECT'
                : activeSpotlight.kind === 'attack'
                ? 'COMBAT'
                : activeSpotlight.kind === 'buy'
                ? 'PURCHASED'
                : 'CARD PLAYED'}
            </span>
            <strong>{activeSpotlight.title}</strong>
            <p>{activeSpotlight.detail}</p>
          </div>
        </div>
      )}

      {/* === SLIDE-OVER RIGHT-HAND GALACTIC CHRONICLE (BATTLE LOG) DRAWER === */}
      {showChronicleDrawer && (
        <div
          className="sw-drawer-backdrop"
          onClick={() => setShowChronicleDrawer(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Galactic Battle Log"
        >
          <aside className="sw-chronicle-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="sw-chronicle-header">
              <div className="sw-chronicle-title">
                <ScrollText size={16} />
                <div>
                  <h3>Galactic Chronicle</h3>
                  <small>{gameState.log.length} battle events</small>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowChronicleDrawer(false)}
                aria-label="Close battle log"
                title="Close (Esc)"
              >
                <X size={16} />
              </button>
            </div>

            <div className="sw-chronicle-filters">
              {(['all', 'combat', 'force', 'base'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`sw-chronicle-chip ${logFilter === cat ? 'active' : ''}`}
                  onClick={() => setLogFilter(cat)}
                >
                  {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                </button>
              ))}
            </div>

            <div className="sw-chronicle-list">
              {filteredLog.length === 0 ? (
                <div className="sw-chronicle-empty">No events in this category yet.</div>
              ) : (
                filteredLog.map((entry) => (
                  <div
                    key={entry.id}
                    className={`log-item sw-log-${entry.faction} sw-log-cat-${entry.category}`}
                  >
                    <span className="sw-log-turn">T{entry.turn}</span> {entry.text}
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}

      {/* === PASS-AND-PLAY PRIVACY HANDOFF CURTAIN === */}
      {privacyHandoffFor && !gameState.winner && (
        <TableDialog
          className="bgh-dialog-frame"
          maxWidth={480}
          label={`Pass device to ${getPlayer(gameState, privacyHandoffFor).name}`}
        >
          <div className="modal-card sw-handoff-modal">
            <FactionEmblem affiliation={seatFaction(gameState, privacyHandoffFor)} size={42} />
            <h2 className="modal-title">
              Pass Device to {getPlayer(gameState, privacyHandoffFor).name}
            </h2>
            <p className="modal-subtitle">
              Turn {gameState.turn} is ready. {isTouch ? 'Tap' : 'Click'} below when only{' '}
              <strong>{getPlayer(gameState, privacyHandoffFor).name}</strong> is viewing the screen.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setPrivacyHandoffFor(null)}
            >
              Reveal Hand &amp; Begin Turn
            </button>
          </div>
        </TableDialog>
      )}

      {/* === 2-CARD ATTACK & DAMAGE CUTSCENE POP-UP (with Peek Board toggle & Fast Mode off-switch) === */}
      {activeClash && !gameState.winner && (
        <SwdbCombatCutsceneModal
          event={activeClash}
          kicker={
            isExpansionGame(gameState)
              ? `${factionShort(seatFaction(gameState, activeClash.faction)).toUpperCase()} ASSAULT`
              : undefined
          }
          peekBoard={clashPeekBoard}
          onTogglePeek={() => setClashPeekBoard((v) => !v)}
          onDisableCutscenes={() => {
            setCutscenesEnabled(false);
            setClashQueue([]);
            setClashPeekBoard(false);
            setSpotlightQueue([]);
            setMenuToast('Cutscenes OFF');
            window.setTimeout(() => setMenuToast(null), 1600);
          }}
          onClose={() => {
            setClashPeekBoard(false);
            setClashQueue((prev) => prev.slice(1));
          }}
        />
      )}

      {showHotkeysModal && <SwdbHotkeysModal onClose={() => setShowHotkeysModal(false)} />}

      {/* === INTERACTIVE PROMPTS MODAL === */}
      {gameState.prompt && canActNow && !gameState.winner && !activeClash && (
        <PromptModal
          state={gameState}
          multiSelectUids={multiSelectUids}
          setMultiSelectUids={setMultiSelectUids}
          commitMove={commitMove}
          onExpand={openInspector}
        />
      )}

      {/* === PILE INSPECTOR MODAL === */}
      {pileView && (
        <PileInspectorModal
          kind={pileView}
          state={gameState}
          myFaction={myFaction}
          onExpand={openInspector}
          onClose={() => setPileView(null)}
        />
      )}

      {/* === CONTEXTUAL CARD, BASE & KEYWORD INSPECTOR + GUIDE === */}
      {helpOpen && (
        <SwdbHelpCard
          target={helpTarget}
          initialTab={helpInitialTab}
          onSelectTarget={(t) => {
            setHelpTarget(t);
            if (t) setHelpInitialTab('inspect');
          }}
          onClose={() => setHelpOpen(false)}
        />
      )}

      {/* === VICTORY OVERLAY === */}
      {gameState.winner && (
        <TableDialog
          className="bgh-dialog-frame"
          maxWidth={560}
          label="Match Victory"
        >
          <div className={`modal-card sw-victory-modal is-${gameState.winner}`}>
            <div className="sw-victory-icon">
              <Trophy size={44} />
            </div>
            <h2 className="modal-title">
              {factionLong(seatFaction(gameState, gameState.winner)).toUpperCase()} VICTORY!
            </h2>
            <p className="modal-subtitle">{gameState.winReason}</p>
            <div className="sw-victory-stats">
              <div>
                <strong>{gameState.players[0].name}</strong>
                <span>Bases Lost: {gameState.players[0].destroyedBaseIds.length}</span>
              </div>
              <div>
                <strong>{gameState.players[1].name}</strong>
                <span>Bases Lost: {gameState.players[1].destroyedBaseIds.length}</span>
              </div>
              <div>
                <strong>Turns Played</strong>
                <span>{gameState.turn}</span>
              </div>
            </div>
            <div className="sw-victory-actions">
              {!isLan && (
                <button type="button" className="btn btn-primary" onClick={() => startOfflineGame(true)}>
                  <RotateCcw size={15} /> Rematch
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={handleBackToSetup}>
                Back to Setup
              </button>
            </div>
          </div>
        </TableDialog>
      )}
    </div>
  );
};

