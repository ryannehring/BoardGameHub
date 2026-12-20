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
import { useLanRoom } from '../../hub/useLanRoom';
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

type SetupMode = 'ai' | 'local' | 'lan';
type PileViewKind = 'my-discard' | 'my-deck' | 'opp-discard' | 'galaxy-discard' | 'exiled' | null;
type LogFilter = 'all' | 'combat' | 'force' | 'base';

interface CombatFeedback {
  id: number;
  text: string;
  tone: 'combat' | 'buy' | 'force';
  targetKey?: string;
}

function getPromptSummary(prompt: PendingPrompt): string {
  switch (prompt.type) {
    case 'choose-base':
      return 'Deploy your next Planetary Base from the selection modal.';
    case 'discard-from-hand':
      return `Choose ${prompt.count} card${prompt.count > 1 ? 's' : ''} from your hand to discard.`;
    case 'choice-inquisitor':
      return `${prompt.cardName}: choose +${prompt.amount} Attack, +${prompt.amount} Resource, or +${prompt.amount} Force.`;
    case 'choice-res-or-repair':
      return `${prompt.cardName}: choose +${prompt.resourcesAmount} Resource or Repair ${prompt.repairAmount} damage.`;
    case 'opponent-choice':
      return `${prompt.cardName}: opponent must choose to discard 1 card or grant ${prompt.kind === 'b-wing' ? '+2 Attack' : '+1 Force'}.`;
    case 'exile-cards':
      return prompt.exactCount
        ? `Select ${prompt.exactCount} card to permanently Exile (or Cancel).`
        : `Select up to ${prompt.maxCount} card${prompt.maxCount > 1 ? 's' : ''} to permanently Exile (or Skip).`;
    case 'free-acquire':
      return `${prompt.sourceName}: choose an eligible Galaxy Row card for free.`;
    case 'coruscant-scry':
      return 'Coruscant Intelligence: choose 1 Galaxy Deck card to keep on top.';
    case 'reveal-galaxy-top':
      return `${prompt.sourceName}: revealed top card of the Galaxy Deck — review and confirm.`;
    case 'jerjerrod-scry':
      return 'Moff Jerjerrod: inspect the top card of the Galaxy Deck (swap if Force is with you).';
    case 'peek-opponent-hand':
      return `${prompt.sourceName}: inspect opponent's hand${prompt.canPlaceOnTop ? ' and place 1 card on top of their deck' : ''}.`;
    case 'recover-discard':
      return `${prompt.sourceName}: return an eligible card from your discard pile to hand.`;
    case 'destroy-capital-ship':
      return `${prompt.sourceName}: select a Capital Ship target to destroy immediately.`;
    case 'choose-damage-target':
      return `${prompt.sourceName}: choose enemy Base or Capital Ship to deal ${prompt.damage} damage.`;
    case 'jawa-buy-discard':
      return `${prompt.sourceName ?? 'Jawa Scavenger'}: exile to purchase an eligible card from Galaxy Discard.`;
    case 'exile-galaxy-row':
      return `${prompt.sourceName}: discard 1 card from the Galaxy Row to replace it.`;
    case 'tatooine-swap':
      return 'Tatooine: swap a Galaxy Row card with a Rebel card from Galaxy Discard (or Skip).';
    case 'pick':
      return `${prompt.title}: ${prompt.reason}`;
  }
}

function computeShipDamagePreview(
  ship: CardInstance,
  attackVal: number,
  isManualSelection: boolean
): string {
  const def = getCardDef(ship.defId);
  const hp = def.hp ?? 3;
  const rem = Math.max(0, hp - ship.damage);
  if (attackVal >= rem) {
    const excess = attackVal - rem;
    if (isManualSelection && excess > 0) {
      return `DESTROY! (no spillover)`;
    }
    return `−${rem} → DESTROY!`;
  }
  return `−${attackVal} HP (${rem - attackVal} left)`;
}

function computeBaseDamagePreview(
  attackVal: number,
  oppShips: CardInstance[],
  oppBase: ActiveBaseState | null,
  baseAttackedThisTurn: boolean
): string {
  if (!oppBase) return `${attackVal} Atk`;
  if (oppShips.length > 0) {
    return `Blocked by ${oppShips.length} Ship${oppShips.length > 1 ? 's' : ''}`;
  }
  const baseDef = getBaseDef(oppBase.defId);
  const baseRem = Math.max(0, baseDef.hp - oppBase.damage);
  const hothActive = baseDef.abilityId === 'hoth-shield' && !baseAttackedThisTurn;
  const dealt = hothActive ? Math.max(0, attackVal - 2) : attackVal;

  if (dealt >= baseRem) {
    return `−${dealt} → DESTROY BASE!`;
  }
  return hothActive
    ? `−${dealt} HP (Shield −2)`
    : `−${dealt} HP (${baseRem - dealt} left)`;
}

const SWDB_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Preparing Galactic Arena…', delayMs: 0 },
  { id: 'bases', label: 'Deploying Starting Bases (Lothal & Dantooine)', delayMs: 260 },
  { id: 'tracks', label: 'Setting Balance of the Force & Outer Rim Pilots', delayMs: 680 },
  { id: 'galaxy', label: 'Dealing the 6-Card Galaxy Row…', delayMs: 1060 },
  { id: 'hand', label: 'Drawing 5-Card Opening Hand…', delayMs: 1680 },
];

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
    const isHost = lan.lobby.hostClientId === lan.clientId;
    const me = lan.lobby.members.find((m) => m.clientId === lan.clientId);
    const myFaction = (me?.meta?.faction as Faction | undefined) ?? null;
    const takenFactions = new Set(
      lan.lobby.members
        .filter((m) => m.clientId !== lan.clientId)
        .map((m) => m.meta?.faction)
        .filter(Boolean)
    );
    const lobbySettings: MatchSettings = normalizeLobbySettings(lan.lobby.settings);
    const lobbyFactions = settingsFactions(lobbySettings);
    const allReady = lan.lobby.members.length === 2 && lan.lobby.members.every((m) => m.ready);

    return (
      <div className="setup-screen sw-setup-bg">
        <div className="setup-container" style={{ maxWidth: 840 }}>
          <div className="sw-setup-topbar">
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleBackToSetup}>
              <ArrowLeft size={14} /> Leave Lobby
            </button>
            <div className="sw-lan-pill">
              {lan.connected ? <Wifi size={14} /> : <WifiOff size={14} />}
              <span>Room {lan.roomId}</span>
              <span className="sw-lan-count">{lan.clientsCount} online</span>
            </div>
          </div>

          <div className="sw-hero">
            <div className="sw-hero-kicker">LAN GALACTIC LOBBY</div>
            <h1>STAR WARS: THE DECKBUILDING GAME</h1>
            <p>
              Share room code <strong>{lan.roomId}</strong> on your local network. Choose{' '}
              {factionPlural(lobbyFactions.empire)} or {factionPlural(lobbyFactions.rebel)} and ready up.
            </p>
          </div>

          {lan.error && <div className="room-action-error">{lan.error}</div>}

          <div className="dash-card-panel sw-lobby-panel">
            <h3 className="sw-panel-heading">Commanders ({lan.lobby.members.length} / 2)</h3>
            <div className="sw-lobby-members">
              {lan.lobby.members.map((m) => {
                const fac = m.meta?.faction as Faction | undefined;
                return (
                  <div key={m.clientId} className="sw-lobby-member-row">
                    <div>
                      <strong>{m.name}</strong>
                      {m.clientId === lan.lobby?.hostClientId && <span className="sw-tag-host">HOST</span>}
                      {m.clientId === lan.clientId && <span className="sw-tag-you">YOU</span>}
                    </div>
                    <div className="sw-lobby-member-meta">
                      <span className={`sw-faction-chip ${fac ? `is-${fac}` : ''}`}>
                        {fac === 'empire' || fac === 'rebel' ? factionLong(lobbyFactions[fac]) : 'Unassigned'}
                      </span>
                      <span className={`sw-ready-chip ${m.ready ? 'ready' : ''}`}>
                        {m.ready ? 'Ready' : 'Not Ready'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="sw-lobby-controls">
              <div className="sw-faction-visual-grid">
                <button
                  type="button"
                  className={`sw-faction-visual-card is-empire ${myFaction === 'empire' ? 'active' : ''}`}
                  disabled={takenFactions.has('empire')}
                  onClick={() =>
                    lan.updateMember({ meta: { faction: 'empire' }, uniqueMetaKey: 'faction' })
                  }
                >
                  <FactionArt faction={lobbyFactions.empire} />
                  <div className="sw-fv-info">
                    <div className="sw-fv-title">
                      <FactionEmblem affiliation={lobbyFactions.empire} size={18} />
                      <strong>{factionLong(lobbyFactions.empire)}</strong>
                    </div>
                    <div className="sw-fv-badges">
                      <span>First seat</span>
                      <span>{startingBaseLabel(lobbyFactions.empire)}</span>
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  className={`sw-faction-visual-card is-rebel ${myFaction === 'rebel' ? 'active' : ''}`}
                  disabled={takenFactions.has('rebel')}
                  onClick={() =>
                    lan.updateMember({ meta: { faction: 'rebel' }, uniqueMetaKey: 'faction' })
                  }
                >
                  <FactionArt faction={lobbyFactions.rebel} />
                  <div className="sw-fv-info">
                    <div className="sw-fv-title">
                      <FactionEmblem affiliation={lobbyFactions.rebel} size={18} />
                      <strong>{factionLong(lobbyFactions.rebel)}</strong>
                    </div>
                    <div className="sw-fv-badges">
                      <span>Second seat</span>
                      <span>{startingBaseLabel(lobbyFactions.rebel)}</span>
                    </div>
                  </div>
                </button>
              </div>

              <div className="sw-lobby-settings">
                <ExpansionSetupFields
                  settings={lobbySettings}
                  disabled={!isHost}
                  onChange={(next) => lan.updateSettings({ ...lan.lobby?.settings, ...next })}
                />
                <label className="sw-toggle-row">
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={lobbySettings.basePool === 'full'}
                    onChange={(e) =>
                      lan.updateSettings({
                        ...lobbySettings,
                        basePool: e.target.checked ? 'full' : 'starter',
                      })
                    }
                  />
                  <span>Full Galaxy Base Pool (All 10 Bases per faction)</span>
                </label>
                <label className="sw-toggle-row">
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={lobbySettings.allowAttackNeutral}
                    onChange={(e) =>
                      lan.updateSettings({
                        ...lobbySettings,
                        allowAttackNeutral: e.target.checked,
                      })
                    }
                  />
                  <span>Optional Rule: Allow attacking Neutral cards in Galaxy Row</span>
                </label>
                <label className="sw-toggle-row">
                  <span>Bases to Win:</span>
                  <select
                    disabled={!isHost}
                    value={lobbySettings.basesToWin}
                    onChange={(e) =>
                      lan.updateSettings({
                        ...lobbySettings,
                        basesToWin: Number(e.target.value) === 4 ? 4 : 3,
                      })
                    }
                  >
                    <option value={3}>3 Bases (Official)</option>
                    <option value={4}>4 Bases (Extended)</option>
                  </select>
                </label>
              </div>

              <div className="sw-lobby-footer">
                <button
                  type="button"
                  className={`btn ${me?.ready ? 'btn-ghost' : 'btn-success'}`}
                  onClick={() => lan.updateMember({ ready: !me?.ready })}
                >
                  <CheckCircle2 size={15} /> {me?.ready ? 'Cancel Ready' : 'Ready Up'}
                </button>
                {isHost && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!allReady}
                    onClick={handleStartLanGame}
                  >
                    <Play size={15} /> Launch Galactic Conflict
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === RENDER SETUP SCREEN ===
  if (!gameState) {
    const setupFactions = settingsFactions(settings);
    return (
      <div className="setup-screen sw-setup-bg">
        <div className="setup-container" style={{ maxWidth: 920 }}>
          <div className="sw-setup-topbar">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Board Game Hub
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => openGuide('rules')}
            >
              <BookOpen size={14} /> HoloNet Guide &amp; Bases
            </button>
          </div>

          <div className="sw-hero">
            <div className="sw-hero-kicker">
              {(settings.edition ?? 'og') === 'cw' ? 'CLONE WARS EDITION' : 'ORIGINAL TRILOGY'} · 90-CARD GALAXY DECK
            </div>
            <h1>STAR WARS: THE DECKBUILDING GAME</h1>
            <p className="sw-hero-sub">
              Contest the Force, deploy Capital Ships, and destroy 3 enemy Bases.
            </p>
          </div>

          <div className="sw-mode-tabs" role="tablist" aria-label="Game Mode">
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'ai'}
              className={`sw-mode-tab ${setupMode === 'ai' ? 'active' : ''}`}
              onClick={() => setSetupMode('ai')}
            >
              <Bot size={16} /> vs AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'local'}
              className={`sw-mode-tab ${setupMode === 'local' ? 'active' : ''}`}
              onClick={() => setSetupMode('local')}
            >
              <Users size={16} /> Local 2P
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'lan'}
              className={`sw-mode-tab ${setupMode === 'lan' ? 'active' : ''}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={16} /> LAN 2P
            </button>
          </div>

          {lan.error && <div className="room-action-error">{lan.error}</div>}

          <div className="dash-card-panel sw-setup-card">
            {setupMode === 'ai' && (
              <>
                <h3 className="sw-panel-heading">Choose Your Allegiance</h3>
                <div className="sw-faction-visual-grid">
                  <button
                    type="button"
                    className={`sw-faction-visual-card is-empire ${humanFaction === 'empire' ? 'active' : ''}`}
                    onClick={() => setHumanFaction('empire')}
                  >
                    <FactionArt faction={setupFactions.empire} />
                    <div className="sw-fv-info">
                      <div className="sw-fv-title">
                        <FactionEmblem affiliation={setupFactions.empire} size={20} />
                        <strong>{factionLong(setupFactions.empire)}</strong>
                      </div>
                      <div className="sw-fv-badges">
                        <span>First seat</span>
                        <span>{startingBaseLabel(setupFactions.empire)}</span>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`sw-faction-visual-card is-rebel ${humanFaction === 'rebel' ? 'active' : ''}`}
                    onClick={() => setHumanFaction('rebel')}
                  >
                    <FactionArt faction={setupFactions.rebel} />
                    <div className="sw-fv-info">
                      <div className="sw-fv-title">
                        <FactionEmblem affiliation={setupFactions.rebel} size={20} />
                        <strong>{factionLong(setupFactions.rebel)}</strong>
                      </div>
                      <div className="sw-fv-badges">
                        <span>Second seat</span>
                        <span>{startingBaseLabel(setupFactions.rebel)}</span>
                      </div>
                    </div>
                  </button>
                </div>

                <div className="sw-input-grid">
                  <label className="sw-field">
                    <span>Commander Callsign</span>
                    <input
                      value={humanFaction === 'empire' ? empireName : rebelName}
                      placeholder={factionLong(setupFactions[humanFaction])}
                      onChange={(e) =>
                        humanFaction === 'empire'
                          ? setEmpireName(e.target.value)
                          : setRebelName(e.target.value)
                      }
                    />
                  </label>
                </div>
              </>
            )}

            {setupMode === 'local' && (
              <>
                <h3 className="sw-panel-heading">Local 2-Player Matchup</h3>
                <div className="sw-faction-visual-grid is-preview">
                  <div className="sw-faction-visual-card is-empire active">
                    <FactionArt faction={setupFactions.empire} />
                    <div className="sw-fv-info">
                      <div className="sw-fv-title">
                        <FactionEmblem affiliation={setupFactions.empire} size={18} />
                        <strong>{factionLong(setupFactions.empire)}</strong>
                      </div>
                      <label className="sw-field" style={{ marginTop: 6 }}>
                        <span>Commander (first seat)</span>
                        <input
                          value={empireName}
                          placeholder={factionLong(setupFactions.empire)}
                          onChange={(e) => setEmpireName(e.target.value)}
                        />
                      </label>
                    </div>
                  </div>
                  <div className="sw-faction-visual-card is-rebel active">
                    <FactionArt faction={setupFactions.rebel} />
                    <div className="sw-fv-info">
                      <div className="sw-fv-title">
                        <FactionEmblem affiliation={setupFactions.rebel} size={18} />
                        <strong>{factionLong(setupFactions.rebel)}</strong>
                      </div>
                      <label className="sw-field" style={{ marginTop: 6 }}>
                        <span>Commander (second seat)</span>
                        <input
                          value={rebelName}
                          placeholder={factionLong(setupFactions.rebel)}
                          onChange={(e) => setRebelName(e.target.value)}
                        />
                      </label>
                    </div>
                  </div>
                </div>
                <label className="sw-toggle-row" style={{ marginTop: 10 }}>
                  <input
                    type="checkbox"
                    checked={usePrivacyCurtain}
                    onChange={(e) => setUsePrivacyCurtain(e.target.checked)}
                  />
                  <span>Show hand-privacy handoff curtain between turns</span>
                </label>
              </>
            )}

            {setupMode === 'lan' && (
              <>
                <h3 className="sw-panel-heading">Create or Join a LAN Room</h3>
                <div className="sw-input-grid">
                  <label className="sw-field">
                    <span>Your Name</span>
                    <input value={lanPlayerName} onChange={(e) => setLanPlayerName(e.target.value)} />
                  </label>
                  <label className="sw-field">
                    <span>Room Code</span>
                    <input
                      value={lanRoomInput}
                      onChange={(e) => setLanRoomInput(e.target.value.toUpperCase())}
                      placeholder="CANTINA"
                    />
                  </label>
                </div>
                <div className="sw-lan-btn-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      lan.createLobby(lanRoomInput, lanPlayerName, {
                        ...settings,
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
                <SeedInputRow value={seedInput} onChange={setSeedInput} />
              </>
            )}

            {setupMode !== 'lan' && (
              <>
                <div className="sw-settings-divider" />
                <ExpansionSetupFields settings={settings} onChange={setSettings} />
                <div className="sw-options-grid">
                  <label className="sw-field">
                    <span>Base Pool</span>
                    <select
                      value={settings.basePool}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          basePool: e.target.value === 'starter' ? 'starter' : 'full',
                        }))
                      }
                    >
                      <option value="full">Full Galaxy (10 Bases / Faction)</option>
                      <option value="starter">Starter Pool (5 Bases / Faction)</option>
                    </select>
                  </label>
                  <label className="sw-field">
                    <span>Victory Threshold</span>
                    <select
                      value={settings.basesToWin}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          basesToWin: Number(e.target.value) === 4 ? 4 : 3,
                        }))
                      }
                    >
                      <option value={3}>3 Bases Destroyed (Official)</option>
                      <option value={4}>4 Bases Destroyed (Extended)</option>
                    </select>
                  </label>
                </div>
                <label className="sw-toggle-row" style={{ marginTop: 10 }}>
                  <input
                    type="checkbox"
                    checked={settings.allowAttackNeutral}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, allowAttackNeutral: e.target.checked }))
                    }
                  />
                  <span>Optional Rule: Allow attacking Neutral cards in the Galaxy Row</span>
                </label>

                <SeedInputRow value={seedInput} onChange={setSeedInput} />

                <div className="sw-start-footer">
                  <button
                    type="button"
                    className="btn btn-primary sw-start-btn"
                    onClick={() => startOfflineGame(false)}
                  >
                    <Play size={16} /> Launch Galactic Conflict
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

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
      </div>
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
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Pass device to ${getPlayer(gameState, privacyHandoffFor).name}`}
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
        </div>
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
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Match Victory"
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
        </div>
      )}
    </div>
  );
};

/* === SUB-MODALS === */

interface PromptModalProps {
  state: StarWarsDeckState;
  multiSelectUids: string[];
  setMultiSelectUids: React.Dispatch<React.SetStateAction<string[]>>;
  commitMove: (updater: (prev: StarWarsDeckState) => StarWarsDeckState, recordUndo?: boolean) => void;
  onExpand: (target: NonNullable<HelpInspectTarget>) => void;
}

const PromptModal: React.FC<PromptModalProps> = ({
  state,
  multiSelectUids,
  setMultiSelectUids,
  commitMove,
  onExpand,
}) => {
  const [tatooineRowUid, setTatooineRowUid] = useState<string | null>(null);
  const [peekBoard, setPeekBoard] = useState(false);
  const isTouch = useIsTouch();
  const tapWord = isTouch ? 'Tap' : 'Click';
  const prompt = state.prompt;
  useEffect(() => {
    setTatooineRowUid(null);
    setPeekBoard(false);
  }, [prompt?.type, state.version]);

  // Allow P hotkey to toggle Peek Board during any choice modal (e.g. Choose Your Next Base),
  // and Esc to return from Peek Board back to the choice modal.
  useEffect(() => {
    if (!prompt) return;
    const onPromptKey = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setPeekBoard((v) => !v);
      } else if (e.key === 'Escape' && peekBoard) {
        e.preventDefault();
        setPeekBoard(false);
      }
    };
    window.addEventListener('keydown', onPromptKey, true);
    return () => window.removeEventListener('keydown', onPromptKey, true);
  }, [prompt, peekBoard]);

  if (!prompt) return null;
  const player = getPlayer(state, prompt.faction);
  const opp = getOpponent(state, prompt.faction);

  const promptLabel =
    prompt.type === 'choose-base'
      ? 'Choose Your Next Base'
      : prompt.type === 'discard-from-hand'
      ? 'Choose Discard'
      : prompt.type === 'free-acquire'
      ? prompt.sourceName
      : prompt.type === 'exile-cards'
      ? 'Exile Cards'
      : prompt.type === 'destroy-capital-ship'
      ? prompt.sourceName
      : prompt.type === 'choose-damage-target'
      ? prompt.sourceName
      : prompt.type === 'tatooine-swap'
      ? 'Tatooine Swap'
      : prompt.type === 'coruscant-scry'
      ? 'Coruscant Intel'
      : prompt.type === 'pick'
      ? prompt.title
      : 'Resolve Card Choice';

  if (peekBoard) {
    return (
      <div className="sw-peek-banner" role="region" aria-label="Peeking at board">
        <Eye size={15} />
        <span>Peeking at Board — <strong>{promptLabel}</strong></span>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setPeekBoard(false)}
        >
          Return to Choice <kbd className="sw-kbd">P</kbd>
        </button>
      </div>
    );
  }

  const peekTrigger = (
    <button
      type="button"
      className="btn btn-ghost btn-sm sw-peek-board-btn"
      onClick={() => setPeekBoard(true)}
      title="Temporarily hide this dialog to inspect the Galaxy Row, Fleet, and Discard piles (P)"
    >
      <Eye size={13} /> Peek Board <kbd className="sw-kbd">P</kbd>
    </button>
  );

  const toggleMulti = (uid: string, limit: number) => {
    setMultiSelectUids((prev) => {
      if (prev.includes(uid)) return prev.filter((x) => x !== uid);
      if (prev.length >= limit) return prev;
      return [...prev, uid];
    });
  };

  if (prompt.type === 'pick') {
    return (
      <PickPromptDialog
        prompt={prompt}
        label={promptLabel}
        peekTrigger={peekTrigger}
        tapWord={tapWord}
        onResolve={(ids) => commitMove((s) => resolvePick(s, ids), false)}
        onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
      />
    );
  }

  if (prompt.type === 'choose-base') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 920 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">Choose Your Next Base</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          <div className="sw-base-choice-grid">
            {player.availableBaseIds.map((baseId) => {
              const def = getBaseDef(baseId);
              return (
                <div
                  key={baseId}
                  className={`sw-base-choice-card sw-aff-${def.faction}`}
                >
                  {def.imageUrl && (
                    <div
                      className="sw-base-choice-img-wrap"
                      onClick={() => onExpand({ kind: 'base', def })}
                      title={`Inspect ${def.name}`}
                    >
                      <img src={def.imageUrl} alt={def.name} className="sw-base-choice-img" />
                      <button
                        type="button"
                        className="sw-expand-btn"
                        aria-label={`Inspect ${def.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onExpand({ kind: 'base', def });
                        }}
                      >
                        <ZoomIn size={13} />
                      </button>
                    </div>
                  )}
                  <div className="sw-base-choice-head">
                    <PlanetOrb base={def} size={32} />
                    <div>
                      <strong>{def.name}</strong>
                      <span className="sw-base-hp-badge">{def.hp} HP</span>
                    </div>
                  </div>
                  <p>{def.abilityText}</p>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => commitMove((s) => chooseNextBase(s, baseId), false)}
                  >
                    Deploy {def.name}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'choice-inquisitor') {
    const amt = prompt.amount;
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 540 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.cardName}</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">Choose one bonus for this turn:</p>
          <div className="sw-choice-row">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => commitMove((s) => resolveInquisitorChoice(s, 'attack'))}
            >
              <Swords size={15} /> +{amt} Attack
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => commitMove((s) => resolveInquisitorChoice(s, 'resource'))}
            >
              <Coins size={15} /> +{amt} Resource{amt > 1 ? 's' : ''}
            </button>
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => commitMove((s) => resolveInquisitorChoice(s, 'force'))}
            >
              <Sparkles size={15} /> +{amt} Force
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'choice-res-or-repair') {
    const baseDamage = player.activeBase?.damage ?? 0;
    const canRepair = Boolean(player.activeBase && baseDamage > 0);
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 540 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.cardName}</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">Choose one effect for this turn:</p>
          <div className="sw-choice-row">
            <button
              type="button"
              className="btn btn-primary sw-choice-option-btn"
              onClick={() => commitMove((s) => resolveChoiceResOrRepair(s, 'resources'))}
            >
              <Coins size={15} />
              <span>
                Gain +{prompt.resourcesAmount} Resource{prompt.resourcesAmount > 1 ? 's' : ''}
              </span>
            </button>
            <button
              type="button"
              className="btn btn-success sw-choice-option-btn"
              disabled={!canRepair}
              title={!canRepair ? 'Base is currently at full HP' : `Repair up to ${prompt.repairAmount} damage`}
              onClick={() => commitMove((s) => resolveChoiceResOrRepair(s, 'repair'))}
            >
              <Shield size={15} />
              <span>
                Repair {prompt.repairAmount} Damage
                {!canRepair ? ' (Base at full HP)' : ` (${baseDamage} dmg)`}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'opponent-choice') {
    const canDiscard = player.hand.length > 0;
    const bonusLabel =
      prompt.kind === 'b-wing'
        ? `${prompt.cardName} gains +2 Attack`
        : `${getPlayer(state, prompt.sourceFaction).name} gains +1 Force`;
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 560 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">
              {player.name}: Respond to {prompt.cardName}
            </h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            {prompt.cardName} forces you to choose one of the following outcomes:
          </p>
          <div className="sw-choice-row">
            <button
              type="button"
              className="btn btn-danger sw-choice-option-btn"
              disabled={!canDiscard}
              title={!canDiscard ? 'Your hand is empty' : 'Discard 1 card from your hand'}
              onClick={() => commitMove((s) => resolveOpponentChoice(s, 'discard'), false)}
            >
              <span>Discard 1 Card{!canDiscard ? ' (Hand empty)' : ''}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary sw-choice-option-btn"
              onClick={() => commitMove((s) => resolveOpponentChoice(s, 'bonus'), false)}
            >
              <span>{bonusLabel}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'discard-from-hand') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">Discard {prompt.count} Card{prompt.count > 1 ? 's' : ''}</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          <div className="sw-modal-card-grid">
            {player.hand.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="hand"
                selected={multiSelectUids.includes(c.uid)}
                onClick={() => toggleMulti(c.uid, prompt.count)}
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
          <div className="sw-modal-footer">
            {prompt.canCancel && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => commitMove((s) => resolveDiscardFromHand(s, []), false)}
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              className="btn btn-danger"
              disabled={multiSelectUids.length !== prompt.count}
              onClick={() => commitMove((s) => resolveDiscardFromHand(s, multiSelectUids), false)}
            >
              Confirm Discard ({multiSelectUids.length}/{prompt.count})
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'exile-cards') {
    const needsExact = prompt.exactCount !== undefined;
    const canConfirm = needsExact
      ? multiSelectUids.length === prompt.exactCount
      : multiSelectUids.length > 0;
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">
              {needsExact
                ? `Exile ${prompt.exactCount} Card`
                : `Exile Up To ${prompt.maxCount} Card${prompt.maxCount > 1 ? 's' : ''}`}
            </h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          {prompt.fromHand && player.hand.length > 0 && (
            <>
              <h4 className="sw-modal-subhead">Your Hand</h4>
              <div className="sw-modal-card-grid">
                {player.hand.map((c) => (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="compact"
                    selected={multiSelectUids.includes(c.uid)}
                    onClick={() => toggleMulti(c.uid, prompt.maxCount)}
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          {prompt.fromDiscard && player.discard.length > 0 && (
            <>
              <h4 className="sw-modal-subhead">Your Discard Pile</h4>
              <div className="sw-modal-card-grid">
                {player.discard.map((c) => (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="compact"
                    selected={multiSelectUids.includes(c.uid)}
                    onClick={() => toggleMulti(c.uid, prompt.maxCount)}
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveExileCards(s, []), false)}
            >
              {needsExact ? 'Cancel' : 'Skip Exile'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canConfirm}
              onClick={() => commitMove((s) => resolveExileCards(s, multiSelectUids), false)}
            >
              Exile Selected ({multiSelectUids.length}/{prompt.maxCount})
              {prompt.drawOnExile ? ` → Draw ${prompt.drawOnExile}` : ''}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'free-acquire') {
    const eligible = state.galaxyRow.filter((c) => {
      const def = getCardDef(c.defId);
      return (
        prompt.allowedAffiliations.includes(def.affiliation) &&
        (prompt.maxCost === null || def.cost <= prompt.maxCost)
      );
    });
    const destTag =
      prompt.destination === 'top-of-deck'
        ? 'FREE → Top of Deck'
        : prompt.destination === 'hand'
        ? prompt.exileAtEndOfTurn
          ? 'FREE → Hand (Exile EOT)'
          : 'FREE → Hand'
        : 'FREE → Discard';
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}: Free Acquisition</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          {eligible.length === 0 ? (
            <div className="sw-empty-slot" style={{ margin: '12px 0' }}>
              No eligible cards are currently in the Galaxy Row.
              {prompt.canDefer
                ? ` You can ${isTouch ? 'tap' : 'click'} "Use Later This Turn" to keep this ability ready after clearing/refreshing the Galaxy Row.`
                : ''}
            </div>
          ) : (
            <div className="sw-modal-card-grid">
              {eligible.map((c) => (
                <DeckCardView
                  key={c.uid}
                  instance={c}
                  variant="hand"
                  effectiveCost={0}
                  canBuy
                  damagePreview={destTag}
                  onClick={() => commitMove((s) => resolveFreeAcquire(s, c.uid, false), false)}
                  onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                />
              ))}
            </div>
          )}
          <div className="sw-modal-footer">
            {prompt.canDefer && (
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => commitMove((s) => resolveFreeAcquire(s, null, true), false)}
              >
                Use Later This Turn
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveFreeAcquire(s, null, false), false)}
            >
              {eligible.length === 0 ? 'Continue' : 'Skip'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'coruscant-scry') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 580 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">Coruscant Imperial Intelligence</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            {tapWord} the card you want to <strong>keep on top</strong> of the Galaxy Deck. The other card
            will be discarded.
          </p>
          <div className="sw-modal-card-grid">
            {prompt.cards.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="hand"
                onClick={() => commitMove((s) => resolveCoruscantScry(s, c.uid), false)}
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'reveal-galaxy-top') {
    const revDef = getCardDef(prompt.card.defId);
    const enemy = enemyFaction(state, prompt.faction);
    const outcomeText =
      revDef.affiliation === 'empire'
        ? prompt.kind === 'scout-trooper'
          ? 'Empire card revealed → Gain +1 Force (card returns to top of Galaxy Deck).'
          : 'Empire card revealed → Draw 1 card (card returns to top of Galaxy Deck).'
        : revDef.affiliation === enemy
        ? 'Enemy card revealed → Discard it to the Galaxy Discard pile!'
        : 'Neutral card revealed → Returned to top of Galaxy Deck (no bonus).';
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 460 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}: Galaxy Deck Intel</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{outcomeText}</p>
          <div style={{ display: 'flex', justifyContent: 'center', margin: '12px 0' }}>
            <DeckCardView
              instance={prompt.card}
              variant="hand"
              onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
            />
          </div>
          <div className="sw-choice-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => commitMove((s) => resolveRevealGalaxyTop(s), false)}
            >
              Confirm Outcome
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'jerjerrod-scry') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 820 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">Moff Jerjerrod: Top of Galaxy Deck</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            {prompt.canSwap
              ? `The Force is with you! ${tapWord} any Galaxy Row card below to swap it with this top card, or keep it on top.`
              : 'You do not hold the Force — you may inspect the top card, then return it to the top of the Galaxy Deck.'}
          </p>
          <h4 className="sw-modal-subhead">Top Card of Galaxy Deck</h4>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <DeckCardView
              instance={prompt.card}
              variant="hand"
              onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
            />
          </div>
          {prompt.canSwap && (
            <>
              <h4 className="sw-modal-subhead">Swap With a Galaxy Row Card (Optional)</h4>
              <div className="sw-modal-card-grid">
                {state.galaxyRow.map((c) => (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="compact"
                    onClick={() => commitMove((s) => resolveJerjerrodScry(s, c.uid), false)}
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => commitMove((s) => resolveJerjerrodScry(s, null), false)}
            >
              Keep on Top of Galaxy Deck
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'peek-opponent-hand') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 780 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}: Opponent&apos;s Hand</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            {prompt.canPlaceOnTop
              ? `The Force is with you! ${tapWord} 1 card from ${opp.name}'s hand to place it on top of their deck.`
              : `Scouting ${opp.name}'s hand (${opp.hand.length} cards). Gain the Force to place a card on top of their deck.`}
          </p>
          {opp.hand.length === 0 ? (
            <div className="sw-empty-slot">{opp.name}&apos;s hand is currently empty.</div>
          ) : (
            <div className="sw-modal-card-grid">
              {opp.hand.map((c) => (
                <DeckCardView
                  key={c.uid}
                  instance={c}
                  variant="hand"
                  canBuy={prompt.canPlaceOnTop}
                  onClick={
                    prompt.canPlaceOnTop
                      ? () => commitMove((s) => resolvePeekOpponentHand(s, c.uid), false)
                      : undefined
                  }
                  onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                />
              ))}
            </div>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => commitMove((s) => resolvePeekOpponentHand(s, null), false)}
            >
              {prompt.canPlaceOnTop ? 'Skip (Leave Hand Unchanged)' : 'Done Scouting'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'recover-discard') {
    const candidates = getRecoverCandidates(player, prompt.filter);
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          {candidates.length === 0 ? (
            <div className="sw-empty-slot" style={{ margin: '12px 0' }}>
              No matching cards are currently in your discard pile.
            </div>
          ) : (
            <div className="sw-modal-card-grid">
              {candidates.map((c) => (
                <DeckCardView
                  key={c.uid}
                  instance={c}
                  variant="hand"
                  canBuy
                  onClick={() => commitMove((s) => resolveRecoverDiscard(s, c.uid, false), false)}
                  onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                />
              ))}
            </div>
          )}
          <div className="sw-modal-footer">
            {prompt.canDefer && (
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => commitMove((s) => resolveRecoverDiscard(s, null, true), false)}
              >
                Use Later This Turn
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveRecoverDiscard(s, null, false), false)}
            >
              {candidates.length === 0 ? 'Continue' : 'Skip'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'destroy-capital-ship') {
    const enemy = enemyFaction(state, prompt.faction);
    const galaxyShips = state.galaxyRow.filter((c) => {
      const d = getCardDef(c.defId);
      return (
        d.type === 'capital-ship' &&
        (prompt.allowAnyGalaxyShips || (prompt.allowEnemyGalaxyShips && d.affiliation === enemy))
      );
    });
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            Choose a Capital Ship to destroy immediately
            {prompt.selfCardUidToExile ? ' (this card will be exiled)' : ''}:
          </p>
          {prompt.allowOppShips && opp.capitalShips.length > 0 && (
            <>
              <h4 className="sw-modal-subhead">Enemy Capital Ships in Play</h4>
              <div className="sw-modal-card-grid">
                {opp.capitalShips.map((ship) => (
                  <DeckCardView
                    key={ship.uid}
                    instance={ship}
                    variant="enemy-ship"
                    canAttackShip
                    damagePreview="INSTANT DESTROY"
                    onClick={() =>
                      commitMove(
                        (s) => resolveDestroyCapitalShip(s, { zone: 'opp-play', uid: ship.uid }),
                        false
                      )
                    }
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          {galaxyShips.length > 0 && (
            <>
              <h4 className="sw-modal-subhead">Capital Ships in Galaxy Row</h4>
              <div className="sw-modal-card-grid">
                {galaxyShips.map((ship) => (
                  <DeckCardView
                    key={ship.uid}
                    instance={ship}
                    variant="enemy-ship"
                    canAttackShip
                    damagePreview="DESTROY IN ROW"
                    onClick={() =>
                      commitMove(
                        (s) => resolveDestroyCapitalShip(s, { zone: 'galaxy-row', uid: ship.uid }),
                        false
                      )
                    }
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveDestroyCapitalShip(s, null), false)}
            >
              Cancel / Use Later
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'choose-damage-target') {
    const oppBaseDefModal = opp.activeBase ? getBaseDef(opp.activeBase.defId) : null;
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 680 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">
              {prompt.sourceName}: Deal {prompt.damage} Damage
            </h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            Exile {prompt.sourceName} and select a target to deal {prompt.damage} direct damage:
          </p>
          <div className="sw-choice-row" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className="btn btn-danger sw-choice-option-btn"
              disabled={!opp.activeBase}
              onClick={() =>
                commitMove((s) => resolveChooseDamageTarget(s, { kind: 'base' }), false)
              }
            >
              <Crosshair size={15} />
              <span>
                {oppBaseDefModal
                  ? `Enemy Base: ${oppBaseDefModal.name} (${Math.max(0, oppBaseDefModal.hp - (opp.activeBase?.damage ?? 0))}/${oppBaseDefModal.hp} HP) → −${prompt.damage}`
                  : 'Enemy Base Destroyed'}
              </span>
            </button>
          </div>
          {opp.capitalShips.length > 0 && (
            <>
              <h4 className="sw-modal-subhead">Or Target an Enemy Capital Ship</h4>
              <div className="sw-modal-card-grid">
                {opp.capitalShips.map((ship) => (
                  <DeckCardView
                    key={ship.uid}
                    instance={ship}
                    variant="enemy-ship"
                    canAttackShip
                    damagePreview={`−${prompt.damage} DAMAGE`}
                    onClick={() =>
                      commitMove(
                        (s) => resolveChooseDamageTarget(s, { kind: 'ship', uid: ship.uid }),
                        false
                      )
                    }
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveChooseDamageTarget(s, null), false)}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'jawa-buy-discard') {
    const eligible = state.galaxyDiscard.filter((c) => {
      const d = getCardDef(c.defId);
      return canSeatBuyAffiliation(state, prompt.faction, d.affiliation);
    });
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName ?? 'Jawa Scavenger'}: Buy from Galaxy Discard</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">
            Exile {prompt.sourceName ?? 'Jawa Scavenger'} and pay normal Resource cost
            {prompt.toHand ? '; the card goes to your hand' : ''} (You have{' '}
            <strong>{state.turnPool.resources} Res</strong>):
          </p>
          {eligible.length === 0 ? (
            <div className="sw-empty-slot">No eligible cards in the Galaxy Discard pile.</div>
          ) : (
            <div className="sw-modal-card-grid">
              {eligible.map((c) => {
                const cost = getEffectivePurchaseCost(state, c.defId);
                const affordable = state.turnPool.resources >= cost;
                return (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="hand"
                    canBuy={affordable}
                    dimmed={!affordable}
                    damagePreview={affordable ? `Buy (${cost} Res)` : `Needs ${cost} Res`}
                    onClick={
                      affordable
                        ? () => commitMove((s) => resolveJawaBuyDiscard(s, c.uid), false)
                        : undefined
                    }
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                );
              })}
            </div>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveJawaBuyDiscard(s, null), false)}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'exile-galaxy-row') {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card">
          <div className="sw-modal-head-row">
            <h2 className="modal-title">{prompt.sourceName}: Discard Galaxy Row Card</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">Choose 1 card in the Galaxy Row to discard and replace:</p>
          <div className="sw-modal-card-grid">
            {state.galaxyRow.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="hand"
                onClick={() => commitMove((s) => resolveExileGalaxyRow(s, c.uid, false), false)}
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
          <div className="sw-modal-footer">
            {prompt.canDefer && (
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => commitMove((s) => resolveExileGalaxyRow(s, null, true), false)}
              >
                Use Later This Turn
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveExileGalaxyRow(s, null, false), false)}
            >
              Skip
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'tatooine-swap') {
    const rebelDiscards = state.galaxyDiscard.filter((c) => getCardDef(c.defId).affiliation === 'rebel');
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={promptLabel}>
        <div className="modal-card" style={{ maxWidth: 860 }}>
          <div className="sw-modal-head-row">
            <h2 className="modal-title">Tatooine Revealed (+1 Resource)</h2>
            {peekTrigger}
          </div>
          <p className="modal-subtitle">{prompt.reason}</p>
          {rebelDiscards.length === 0 ? (
            <div className="sw-empty-slot" style={{ margin: '12px 0' }}>
              No Rebel cards are currently in the Galaxy Discard pile. (+1 Resource already gained!)
            </div>
          ) : (
            <>
              <h4 className="sw-modal-subhead">1. Select Galaxy Row Card to Swap Out</h4>
              <div className="sw-modal-card-grid">
                {state.galaxyRow.map((c) => (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="compact"
                    selected={tatooineRowUid === c.uid}
                    onClick={() => setTatooineRowUid(c.uid)}
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
              <h4 className="sw-modal-subhead">
                2. {tapWord} a Rebel Card from Galaxy Discard to Swap In
              </h4>
              <div className="sw-modal-card-grid">
                {rebelDiscards.map((c) => (
                  <DeckCardView
                    key={c.uid}
                    instance={c}
                    variant="compact"
                    canBuy={Boolean(tatooineRowUid)}
                    dimmed={!tatooineRowUid}
                    onClick={
                      tatooineRowUid
                        ? () =>
                            commitMove(
                              (s) =>
                                resolveTatooineSwap(s, {
                                  rowCardUid: tatooineRowUid,
                                  discardCardUid: c.uid,
                                }),
                              false
                            )
                        : undefined
                    }
                    onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
                  />
                ))}
              </div>
            </>
          )}
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveTatooineSwap(s, null), false)}
            >
              {rebelDiscards.length === 0 ? 'Continue' : 'Skip Swap'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

const PileInspectorModal: React.FC<{
  kind: Exclude<PileViewKind, null>;
  state: StarWarsDeckState;
  myFaction: Faction;
  onExpand: (target: NonNullable<HelpInspectTarget>) => void;
  onClose: () => void;
}> = ({ kind, state, myFaction, onExpand, onClose }) => {
  const me = getPlayer(state, myFaction);
  const opp = getOpponent(state, myFaction);

  let title = '';
  let subtitle = '';
  let cards: CardInstance[] = [];

  if (kind === 'my-discard') {
    title = `${me.name} Discard Pile (${me.discard.length})`;
    cards = [...me.discard].reverse();
  } else if (kind === 'my-deck') {
    title = `${me.name} Draw Deck (${me.deck.length})`;
    subtitle = 'Sorted alphabetically so draw order remains hidden.';
    cards = [...me.deck].sort((a, b) =>
      getCardDef(a.defId).name.localeCompare(getCardDef(b.defId).name)
    );
  } else if (kind === 'opp-discard') {
    title = `${opp.name} Discard Pile (${opp.discard.length})`;
    cards = [...opp.discard].reverse();
  } else if (kind === 'galaxy-discard') {
    title = `Galaxy Discard Pile (${state.galaxyDiscard.length})`;
    cards = [...state.galaxyDiscard].reverse();
  } else if (me.exile || opp.exile) {
    const mine = me.exile ?? [];
    const theirs = opp.exile ?? [];
    cards = [...[...mine].reverse(), ...[...theirs].reverse(), ...[...state.exiled].reverse()];
    title = `Exiled Cards (${cards.length})`;
    subtitle = `${me.name}: ${mine.length} · ${opp.name}: ${theirs.length}${
      state.exiled.length > 0 ? ` · Shared: ${state.exiled.length}` : ''
    }. Each player has their own exile pile; yours is listed first.`;
  } else {
    title = `Exiled Cards (${state.exiled.length})`;
    cards = [...state.exiled].reverse();
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="sw-modal-header-row">
          <div>
            <h2 className="modal-title">{title}</h2>
            {subtitle && <p className="modal-subtitle">{subtitle}</p>}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        {cards.length === 0 ? (
          <p className="sw-inspector-placeholder">This pile is currently empty.</p>
        ) : (
          <div className="sw-modal-card-grid">
            {cards.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="compact"
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
