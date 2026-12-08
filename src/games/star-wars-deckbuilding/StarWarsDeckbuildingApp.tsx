import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  Coins,
  Crosshair,
  Eye,
  Flame,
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
import { takeAiStep } from './ai';
import { BaseCardView, CompactForceMeter, DeckCardView, FactionEmblem, PlanetOrb } from './CardView';
import { baseImageUrl, cardImageUrl, getBaseDef, getCardDef, otherFaction } from './data';
import {
  activateBaseAbility,
  activateCardAbility,
  attackGalaxyCard,
  attackOpponent,
  canAttackGalaxyCard,
  canPurchaseGalaxyCard,
  canPurchaseOuterRimPilot,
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
  hasForce,
  playAllSimpleCards,
  playCard,
  purchaseGalaxyCard,
  purchaseOuterRimPilot,
  resolveCoruscantScry,
  resolveDestroyEnemyShip,
  resolveDiscardFromHand,
  resolveExileCards,
  resolveExileGalaxyRow,
  resolveFreeAcquire,
  resolveInquisitorChoice,
  resolveJawaBuyDiscard,
  resolveRecoverUnique,
  resolveScryOwnDeck,
} from './engine';
import { SwdbHelpCard, type HelpInspectTarget, type HelpTab } from './SwdbHelpCard';
import type {
  ActiveBaseState,
  CardInstance,
  Faction,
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
      return `${prompt.cardName}: choose +1 Attack, +1 Resource, or +1 Force.`;
    case 'exile-cards':
      return `Select up to ${prompt.maxCount} card${prompt.maxCount > 1 ? 's' : ''} to permanently Exile (or Skip).`;
    case 'free-acquire':
      return 'Choose an eligible Galaxy Row card to acquire for free.';
    case 'coruscant-scry':
      return 'Coruscant Intelligence: choose 1 Galaxy Deck card to keep on top.';
    case 'scry-own-deck':
      return 'Scout Top Card: keep it on top of your deck or discard it.';
    case 'recover-unique':
      return 'Millennium Falcon: recover a Unique card from your discard pile to hand.';
    case 'destroy-enemy-ship':
      return `${prompt.sourceName}: select an enemy Capital Ship to destroy immediately.`;
    case 'jawa-buy-discard':
      return `Jawa Salvage: acquire a card (cost ≤ ${prompt.maxCost}) from Galaxy Discard.`;
    case 'exile-galaxy-row':
      return `${prompt.sourceName}: discard 1 card from the Galaxy Row to replace it.`;
  }
}

function computeShipDamagePreview(ship: CardInstance, attackVal: number): string {
  const def = getCardDef(ship.defId);
  const hp = def.hp ?? 3;
  const rem = Math.max(0, hp - ship.damage);
  if (attackVal >= rem) {
    const overflow = attackVal - rem;
    return overflow > 0 ? `DESTROY! (+${overflow} overflow)` : `−${rem} → DESTROY!`;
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
  const baseDef = getBaseDef(oppBase.defId);
  const baseRem = Math.max(0, baseDef.hp - oppBase.damage);
  const totalShipRem = oppShips.reduce((acc, s) => {
    const hp = getCardDef(s.defId).hp ?? 3;
    return acc + Math.max(0, hp - s.damage);
  }, 0);

  let afterShips = Math.max(0, attackVal - totalShipRem);
  const shipAbsorbed = Math.min(attackVal, totalShipRem);
  const hothActive = baseDef.abilityId === 'hoth-shield' && !baseAttackedThisTurn;
  if (afterShips > 0 && hothActive) {
    afterShips = Math.max(0, afterShips - 2);
  }

  if (totalShipRem > 0 && afterShips === 0) {
    return `Fleet −${shipAbsorbed} HP`;
  }
  if (afterShips >= baseRem) {
    return totalShipRem > 0
      ? `Clear Fleet & DESTROY Base!`
      : `−${afterShips} → DESTROY BASE!`;
  }
  if (totalShipRem > 0) {
    return `Fleet −${shipAbsorbed} · Base −${afterShips}`;
  }
  return hothActive
    ? `−${afterShips} HP (Shield −2)`
    : `−${afterShips} HP (${baseRem - afterShips} left)`;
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
  const [empireName, setEmpireName] = useState('Galactic Empire');
  const [rebelName, setRebelName] = useState('Rebel Alliance');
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
  const [combatFeedback, setCombatFeedback] = useState<CombatFeedback | null>(null);
  const combatTimerRef = useRef<number | null>(null);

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

  // AI step timer (runs smoothly step-by-step when active player is AI, waiting for setup waves to finish)
  const aiTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (!gameState || gameState.winner || isLan || setupAnim.isAnimating) return;
    const activePlayer = getPlayer(gameState, gameState.activeFaction);
    const promptOwnerIsAI = gameState.prompt
      ? getPlayer(gameState, gameState.prompt.faction).isAI
      : activePlayer.isAI;

    if (!promptOwnerIsAI) return;

    aiTimerRef.current = window.setTimeout(() => {
      setGameState((curr) => {
        if (!curr || curr.winner) return curr;
        return takeAiStep(curr);
      });
    }, 460);

    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, [gameState, isLan, setupAnim.isAnimating]);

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
    return myPlayer.hand.some((c) => getCardDef(c.defId).effect !== 'choice-inquisitor');
  }, [gameState, isMyTurn, viewerFaction]);

  // Global keyboard shortcuts: Escape/Space skips setup animation; Escape closes modals/drawers; P triggers Play All
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (setupAnim.isAnimating && (e.key === 'Escape' || e.key === ' ')) {
        e.preventDefault();
        setupAnim.skip();
        return;
      }
      if (e.key === 'Escape') {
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

      if (
        (e.key === 'p' || e.key === 'P') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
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
        if (
          helpOpen ||
          pileView ||
          showChronicleDrawer ||
          privacyHandoffFor !== null ||
          !gameState ||
          gameState.winner ||
          gameState.prompt
        ) {
          return;
        }
        if (canPlayAnySimple) {
          e.preventDefault();
          commitMove((s) => playAllSimpleCards(s));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    helpOpen,
    pileView,
    showChronicleDrawer,
    selectedAttackers.length,
    privacyHandoffFor,
    gameState,
    canPlayAnySimple,
    commitMove,
    setupAnim.isAnimating,
    setupAnim.skip,
  ]);

  // Start local / vs-AI game
  const startOfflineGame = (freshRematch = false) => {
    const state = createStarWarsDeckGame({
      empireName: setupMode === 'ai' ? (humanFaction === 'empire' ? empireName : 'Empire AI') : empireName,
      rebelName: setupMode === 'ai' ? (humanFaction === 'rebel' ? rebelName : 'Rebel AI') : rebelName,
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
    const lanSettings: MatchSettings = {
      basePool: lan.lobby.settings?.basePool === 'starter' ? 'starter' : 'full',
      basesToWin: lan.lobby.settings?.basesToWin === 4 ? 4 : 3,
      allowAttackNeutral: Boolean(lan.lobby.settings?.allowAttackNeutral),
    };
    const lobbySeed =
      typeof lan.lobby.settings?.seed === 'number' && Number.isFinite(lan.lobby.settings.seed)
        ? lan.lobby.settings.seed
        : resolveGameSeed(seedInput);
    const initial = createStarWarsDeckGame({
      empireName: empMember.name || 'Empire',
      rebelName: rebMember.name || 'Rebels',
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
    const lobbySettings: MatchSettings = {
      basePool: lan.lobby.settings?.basePool === 'starter' ? 'starter' : 'full',
      basesToWin: lan.lobby.settings?.basesToWin === 4 ? 4 : 3,
      allowAttackNeutral: Boolean(lan.lobby.settings?.allowAttackNeutral),
    };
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
              Share room code <strong>{lan.roomId}</strong> on your local network. Choose Empire or
              Rebels and ready up.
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
                        {fac === 'empire' ? 'Galactic Empire' : fac === 'rebel' ? 'Rebel Alliance' : 'Unassigned'}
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
                  <div className="sw-fv-art">
                    <img src={baseImageUrl('base-lothal')} alt="Lothal" className="sw-fv-base-img" />
                    <img src={cardImageUrl('emp-darth-vader')} alt="Darth Vader" className="sw-fv-hero-img" />
                  </div>
                  <div className="sw-fv-info">
                    <div className="sw-fv-title">
                      <FactionEmblem affiliation="empire" size={18} />
                      <strong>Galactic Empire</strong>
                    </div>
                    <div className="sw-fv-badges">
                      <span>Turn 1 Initiative</span>
                      <span>Lothal (8 HP)</span>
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
                  <div className="sw-fv-art">
                    <img src={baseImageUrl('base-dantooine')} alt="Dantooine" className="sw-fv-base-img" />
                    <img src={cardImageUrl('reb-luke')} alt="Luke Skywalker" className="sw-fv-hero-img" />
                  </div>
                  <div className="sw-fv-info">
                    <div className="sw-fv-title">
                      <FactionEmblem affiliation="rebel" size={18} />
                      <strong>Rebel Alliance</strong>
                    </div>
                    <div className="sw-fv-badges">
                      <span>Max Force (+3)</span>
                      <span>Dantooine (8 HP)</span>
                    </div>
                  </div>
                </button>
              </div>

              <div className="sw-lobby-settings">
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
              <BookOpen size={14} /> HoloNet Guide &amp; 20 Bases
            </button>
          </div>

          <div className="sw-hero">
            <div className="sw-hero-kicker">ORIGINAL TRILOGY CORE SET · 90 CARDS · 20 BASES</div>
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
                    <div className="sw-fv-art">
                      <img src={baseImageUrl('base-lothal')} alt="Lothal Base" className="sw-fv-base-img" />
                      <img src={cardImageUrl('emp-darth-vader')} alt="Darth Vader" className="sw-fv-hero-img" />
                    </div>
                    <div className="sw-fv-info">
                      <div className="sw-fv-title">
                        <FactionEmblem affiliation="empire" size={20} />
                        <strong>Galactic Empire</strong>
                      </div>
                      <div className="sw-fv-badges">
                        <span>Turn 1</span>
                        <span>Lothal · 8 HP</span>
                        <span>Star Destroyers &amp; Bounty</span>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`sw-faction-visual-card is-rebel ${humanFaction === 'rebel' ? 'active' : ''}`}
                    onClick={() => setHumanFaction('rebel')}
                  >
                    <div className="sw-fv-art">
                      <img src={baseImageUrl('base-dantooine')} alt="Dantooine Base" className="sw-fv-base-img" />
                      <img src={cardImageUrl('reb-luke')} alt="Luke Skywalker" className="sw-fv-hero-img" />
                    </div>
                    <div className="sw-fv-info">
                      <div className="sw-fv-title">
                        <FactionEmblem affiliation="rebel" size={20} />
                        <strong>Rebel Alliance</strong>
                      </div>
                      <div className="sw-fv-badges">
                        <span>Max Force +3</span>
                        <span>Dantooine · 8 HP</span>
                        <span>Heroes &amp; Sabotage</span>
                      </div>
                    </div>
                  </button>
                </div>

                <div className="sw-input-grid">
                  <label className="sw-field">
                    <span>Commander Callsign</span>
                    <input
                      value={humanFaction === 'empire' ? empireName : rebelName}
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
                    <div className="sw-fv-art">
                      <img src={baseImageUrl('base-lothal')} alt="Lothal Base" className="sw-fv-base-img" />
                      <img src={cardImageUrl('emp-darth-vader')} alt="Darth Vader" className="sw-fv-hero-img" />
                    </div>
                    <div className="sw-fv-info">
                      <div className="sw-fv-title">
                        <FactionEmblem affiliation="empire" size={18} />
                        <strong>Galactic Empire</strong>
                      </div>
                      <label className="sw-field" style={{ marginTop: 6 }}>
                        <span>Commander (Turn 1)</span>
                        <input value={empireName} onChange={(e) => setEmpireName(e.target.value)} />
                      </label>
                    </div>
                  </div>
                  <div className="sw-faction-visual-card is-rebel active">
                    <div className="sw-fv-art">
                      <img src={baseImageUrl('base-dantooine')} alt="Dantooine Base" className="sw-fv-base-img" />
                      <img src={cardImageUrl('reb-luke')} alt="Luke Skywalker" className="sw-fv-hero-img" />
                    </div>
                    <div className="sw-fv-info">
                      <div className="sw-fv-title">
                        <FactionEmblem affiliation="rebel" size={18} />
                        <strong>Rebel Alliance</strong>
                      </div>
                      <label className="sw-field" style={{ marginTop: 6 }}>
                        <span>Commander (Max Force +3)</span>
                        <input value={rebelName} onChange={(e) => setRebelName(e.target.value)} />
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
  const myPlayer = getPlayer(gameState, myFaction);
  const oppPlayer = getPlayer(gameState, oppFaction);
  const empirePlayer = gameState.players[0];
  const rebelPlayer = gameState.players[1];
  const activePlayer = getPlayer(gameState, gameState.activeFaction);
  const basesToWin = gameState.settings.basesToWin;
  // Empire's score = Rebel bases destroyed; Rebel's score = Empire bases destroyed
  const empireScore = rebelPlayer.destroyedBaseIds.length;
  const rebelScore = empirePlayer.destroyedBaseIds.length;

  const selectedUnitOnly = selectedAttackers.every((uid) =>
    myPlayer.inPlay.some((c) => c.uid === uid && !c.attacked)
  );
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
    if (!selectedUnitOnly) return 0;
    let sum = 0;
    for (const uid of selectedAttackers) {
      const card = myPlayer.inPlay.find((c) => c.uid === uid);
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

  const myBaseAbility = isMyTurn
    ? getBaseAbilityAvailability(gameState)
    : { hasAbility: false, canUse: false, label: '' };
  const attackVerb = myFaction === 'empire' ? 'Bounty' : 'Sabotage';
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
        : selectedUnitOnly && canAttackGalaxyCard(gameState, c.uid, selectedAttackers)
    );

  const canAttackOppBase =
    isMyTurn && !gameState.prompt && selectedAttackForBase > 0 && oppPlayer.activeBase !== null;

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
        text: `${setupAnim.currentLabel} (Press Space or Skip to start immediately)`,
      };
    }
    if (gameState.winner) {
      return {
        badge: 'VICTORY',
        tone: 'gold',
        text: `${gameState.winner === 'empire' ? 'Galactic Empire' : 'Rebel Alliance'} has claimed victory!`,
      };
    }
    if (gameState.prompt) {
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
        text: `Click cards in your hand to deploy them (${handCount} in hand), or press P to Play All.`,
      };
    }
    const hints: string[] = [];
    if (canBuyAnyRow) {
      hints.push(`Buy glowing Galaxy Row cards (${gameState.turnPool.resources} Res)`);
    }
    if (canAttackAnyRow) {
      hints.push(`${attackVerb} pulsing row targets (${selectedAttackForRow} Unit Atk)`);
    }
    if (canAttackAnyShip) {
      hints.push(`Strike enemy Capital Ships (${selectedAttackForBase} Atk)`);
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
      text: 'All actions spent — click End Turn to discard and draw 5 fresh cards.',
    };
  })();

  const topDiscard =
    myPlayer.discard.length > 0 ? myPlayer.discard[myPlayer.discard.length - 1] : null;
  const topDiscardDef = topDiscard ? getCardDef(topDiscard.defId) : null;
  const showDiscardImg = Boolean(
    topDiscardDef?.imageUrl && failedDiscardUrl !== topDiscardDef.imageUrl
  );

  const filteredLog =
    logFilter === 'all'
      ? gameState.log
      : gameState.log.filter((entry) => entry.category === logFilter);

  return (
    <div className="app-shell sw-table-shell">
      <SetupStageToast setup={setupAnim} />

      {/* === SLIM SPIRIT-ISLAND-STYLE TOP FLOW BAR === */}
      <header className="top-bar sw-flow-bar">
        <div className="sw-flow-left">
          <span className="sw-brand-title">STAR WARS: DBG</span>
          <span className="turn-badge sw-turn-pill">T{gameState.turn}</span>
          <span className={`sw-active-pill is-${gameState.activeFaction}`}>
            <FactionEmblem affiliation={gameState.activeFaction} size={13} />
            <span className="sw-active-name">{activePlayer.name}</span>
            {activePlayer.isAI && <span className="sw-ai-dots">AI</span>}
          </span>
        </div>

        <div className={`sw-flow-center ${setupAnim.waveClass('tracks', 'slide')}`}>
          <CompactForceMeter
            forceTrack={gameState.forceTrack}
            activeFaction={gameState.activeFaction}
            onInspectForce={() => openGuide('keywords')}
          />

          <div
            className="sw-score-pips-bar"
            title={`Destroyed Bases Score — First to ${basesToWin} wins`}
          >
            <div className="sw-score-side is-empire">
              <FactionEmblem affiliation="empire" size={12} />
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
              <FactionEmblem affiliation="rebel" size={12} />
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
                          Claim Empire
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => lan.claimSeat('rebel')}
                        >
                          Claim Rebels
                        </button>
                      </>
                    ) : undefined,
                  }
                : null
            }
            actions={[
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
            <Flame size={13} /> Play All Cards <kbd className="sw-kbd">P</kbd>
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
                  faction={oppFaction}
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
                    <Shield size={12} /> Enemy Capital Ships ({oppPlayer.capitalShips.length})
                    {oppPlayer.capitalShips.length > 0 && canAttackAnyShip && (
                      <em className="sw-strip-target-hint"> · Click a ship to target first</em>
                    )}
                  </span>
                  <div className="sw-mini-piles">
                    <span title="Opponent Hand">Hand: {oppPlayer.hand.length}</span>
                    <span title="Opponent Deck">Deck: {oppPlayer.deck.length}</span>
                    <button
                      type="button"
                      className="sw-pile-link"
                      onClick={() => setPileView('opp-discard')}
                    >
                      Discard: {oppPlayer.discard.length}
                    </button>
                  </div>
                </div>
                {oppPlayer.capitalShips.length === 0 ? (
                  <div className="sw-empty-slot">
                    No enemy Capital Ships defending — enemy Base is open to direct assault.
                  </div>
                ) : (
                  <div className="sw-cards-row">
                    {oppPlayer.capitalShips.map((ship) => {
                      const shipDef = getCardDef(ship.defId);
                      const canHit = isMyTurn && !gameState.prompt && selectedAttackForBase > 0;
                      const preview = canHit
                        ? computeShipDamagePreview(ship, selectedAttackForBase)
                        : undefined;
                      return (
                        <DeckCardView
                          key={ship.uid}
                          instance={ship}
                          variant="enemy-ship"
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
                  </div>
                )}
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
                    Exiled: {gameState.exiled.length}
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
              </div>
            </div>

            <div className="sw-galaxy-grid">
              {gameState.galaxyRow.map((card, rowIdx) => {
                const def = getCardDef(card.defId);
                const effCost = getEffectivePurchaseCost(gameState, card.defId);
                const isBuyableFaction = def.affiliation === myFaction || def.affiliation === 'neutral';
                const isAttackableFaction =
                  def.affiliation === oppFaction ||
                  (gameState.settings.allowAttackNeutral && def.affiliation === 'neutral');
                const canBuy = isMyTurn && canPurchaseGalaxyCard(gameState, card.uid);
                const canAtk =
                  isMyTurn &&
                  isAttackableFaction &&
                  (selectedAttackers.length === 0
                    ? canAttackGalaxyCard(gameState, card.uid)
                    : selectedUnitOnly && canAttackGalaxyCard(gameState, card.uid, selectedAttackers));

                return (
                  <div
                    key={card.uid}
                    className={setupAnim.waveClass('galaxy', 'deal')}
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
                  </div>
                );
              })}

              {/* Outer Rim Pilot Stack */}
              <div
                className={`sw-pilot-stack-wrap ${setupAnim.waveClass('tracks', 'slide')}`}
                style={setupAnim.itemStyle('tracks', 1, 90)}
              >
                <DeckCardView
                  def={getCardDef('neu-outer-rim-pilot')}
                  variant="galaxy"
                  canBuy={isMyTurn && canPurchaseOuterRimPilot(gameState)}
                  onBuy={() => {
                    commitMove((s) => purchaseOuterRimPilot(s));
                    triggerCombatFeedback('Acquired Outer Rim Pilot (2 Res)', 'buy');
                  }}
                  onExpand={(d) => openInspector({ kind: 'card', def: d })}
                />
                <span className="sw-pilot-remaining-badge">
                  ×{gameState.outerRimPilots.length} left
                </span>
              </div>
            </div>
          </section>

          {/* 3. YOUR BASE + CAPITAL SHIPS + PLAYED UNITS */}
          <section className="sw-zone sw-zone-self">
            <div className="sw-zone-row">
              <div
                className={setupAnim.waveClass('bases', 'drop')}
                style={setupAnim.itemStyle('bases', 1, 140)}
              >
                <BaseCardView
                  baseState={myPlayer.activeBase}
                  faction={myFaction}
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
                  onActivateBase={() => commitMove((s) => activateBaseAbility(s))}
                  onExpandBase={(def) => openInspector({ kind: 'base', def })}
                />
              </div>

              <div className="sw-play-area">
                <div className="sw-strip-header">
                  <span>
                    <Swords size={12} /> Deployed Fleet &amp; Units (
                    {myPlayer.capitalShips.length} Ships · {myPlayer.inPlay.length} Units)
                  </span>
                  {isMyTurn && (myPlayer.inPlay.length > 0 || myPlayer.capitalShips.length > 0) && (
                    <div className="sw-attacker-helpers">
                      <span className="sw-helper-hint">
                        {selectedAttackers.length > 0
                          ? `${selectedAttackers.length} selected (${selectedAttackForBase} Atk)`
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
                    Play cards from your fanned hand below to generate Resources, Force, and Attack.
                  </div>
                ) : (
                  <div className="sw-cards-row">
                    {myPlayer.capitalShips.map((ship) => {
                      const avail = isMyTurn
                        ? getCardAbilityAvailability(gameState, ship)
                        : { hasAbility: false, canUse: false, label: '' };
                      const effAtk = getEffectiveCardAttack(gameState, ship, false);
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
                      const effAtk = getEffectiveCardAttack(gameState, unit, false);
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
          </section>

          {/* 4. HAND & TURN COMMAND DOCK */}
          <section className={`sw-hand-dock is-${myFaction}`}>
            <div className="sw-dock-bar">
              <div className="sw-pool-meters">
                <div className="sw-meter sw-meter-res">
                  <Coins size={15} />
                  <span>Resources</span>
                  <strong>{gameState.activeFaction === myFaction ? gameState.turnPool.resources : 0}</strong>
                </div>
                <div className="sw-meter sw-meter-atk">
                  <Swords size={15} />
                  <span>Ready Attack</span>
                  <strong>{isMyTurn ? selectedAttackForBase : 0}</strong>
                </div>
                <div className="sw-meter sw-meter-row">
                  <Crosshair size={15} />
                  <span>Row Attack</span>
                  <strong>{isMyTurn ? selectedAttackForRow : 0}</strong>
                </div>
                <div className={`sw-meter sw-meter-force ${hasForce(gameState, myFaction) ? 'active' : ''}`}>
                  <Sparkles size={15} />
                  <span>{hasForce(gameState, myFaction) ? 'Force With You' : 'No Force'}</span>
                </div>
              </div>

              <div className="sw-dock-actions">
                <span className="sw-hand-count-pill" title="Cards currently in your hand">
                  <Layers size={12} /> Hand <strong>{handCount}</strong>
                </span>
                <button
                  type="button"
                  className="btn btn-accent btn-sm"
                  disabled={!canPlayAnySimple}
                  onClick={() => commitMove((s) => playAllSimpleCards(s))}
                  title="Play all simple cards (Hotkey: P)"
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
                    <div className="sw-card-back-inner">
                      <FactionEmblem affiliation={myFaction} size={24} />
                      <span className="sw-card-back-sub">DRAW</span>
                    </div>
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

              {/* Center: Tactile Fanned Hand (shared hub CardHandFan) */}
              <CardHandFan
                className={`sw-hand-fan ${handCount === 0 ? 'is-empty' : ''}`}
                items={myPlayer.hand}
                getKey={(card) => card.uid}
                mobileLayout="scroll"
                ariaLabel="Your hand"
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
                      ? 'Hand empty — finish purchases or attacks, then click End Turn.'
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
          </section>
        </main>
      </div>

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
        <div className="modal-backdrop">
          <div className="modal-card sw-handoff-modal">
            <FactionEmblem affiliation={privacyHandoffFor} size={42} />
            <h2 className="modal-title">
              Pass Device to {getPlayer(gameState, privacyHandoffFor).name}
            </h2>
            <p className="modal-subtitle">
              Turn {gameState.turn} is ready. Click below when only{' '}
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

      {/* === INTERACTIVE PROMPTS MODAL === */}
      {gameState.prompt && canActNow && !gameState.winner && (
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
        <div className="modal-backdrop">
          <div className={`modal-card sw-victory-modal is-${gameState.winner}`}>
            <div className="sw-victory-icon">
              <Trophy size={44} />
            </div>
            <h2 className="modal-title">
              {gameState.winner === 'empire' ? 'GALACTIC EMPIRE' : 'REBEL ALLIANCE'} VICTORY!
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
  const prompt = state.prompt;
  if (!prompt) return null;
  const player = getPlayer(state, prompt.faction);
  const opp = getOpponent(state, prompt.faction);

  const toggleMulti = (uid: string, limit: number) => {
    setMultiSelectUids((prev) => {
      if (prev.includes(uid)) return prev.filter((x) => x !== uid);
      if (prev.length >= limit) return prev;
      return [...prev, uid];
    });
  };

  if (prompt.type === 'choose-base') {
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 920 }}>
          <h2 className="modal-title">Choose Your Next Base</h2>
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
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 520 }}>
          <h2 className="modal-title">{prompt.cardName}</h2>
          <p className="modal-subtitle">Choose one bonus for this turn:</p>
          <div className="sw-choice-row">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => commitMove((s) => resolveInquisitorChoice(s, 'attack'))}
            >
              <Swords size={15} /> +1 Attack
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => commitMove((s) => resolveInquisitorChoice(s, 'resource'))}
            >
              <Coins size={15} /> +1 Resource
            </button>
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => commitMove((s) => resolveInquisitorChoice(s, 'force'))}
            >
              <Sparkles size={15} /> +1 Force
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'discard-from-hand') {
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">Discard {prompt.count} Card{prompt.count > 1 ? 's' : ''}</h2>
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
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">Exile Up To {prompt.maxCount} Card{prompt.maxCount > 1 ? 's' : ''}</h2>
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
              Skip Exile
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={multiSelectUids.length === 0}
              onClick={() => commitMove((s) => resolveExileCards(s, multiSelectUids), false)}
            >
              Exile Selected ({multiSelectUids.length}/{prompt.maxCount})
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
        (def.affiliation === prompt.faction || def.affiliation === 'neutral') &&
        (prompt.maxCost === null || def.cost <= prompt.maxCost)
      );
    });
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">Free Acquisition</h2>
          <p className="modal-subtitle">{prompt.reason}</p>
          <div className="sw-modal-card-grid">
            {eligible.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="hand"
                onClick={() => commitMove((s) => resolveFreeAcquire(s, c.uid), false)}
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveFreeAcquire(s, null), false)}
            >
              Skip
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'coruscant-scry') {
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 580 }}>
          <h2 className="modal-title">Coruscant Imperial Intelligence</h2>
          <p className="modal-subtitle">
            Click the card you want to <strong>keep on top</strong> of the Galaxy Deck. The other card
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

  if (prompt.type === 'scry-own-deck') {
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ maxWidth: 440 }}>
          <h2 className="modal-title">Scout Top Card of Deck</h2>
          <p className="modal-subtitle">Keep this card on top of your deck, or discard it?</p>
          <div style={{ display: 'flex', justifyContent: 'center', margin: '14px 0' }}>
            <DeckCardView
              instance={prompt.card}
              variant="hand"
              onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
            />
          </div>
          <div className="sw-choice-row">
            <button
              type="button"
              className="btn btn-success"
              onClick={() => commitMove((s) => resolveScryOwnDeck(s, false), false)}
            >
              Keep on Top
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => commitMove((s) => resolveScryOwnDeck(s, true), false)}
            >
              Discard It
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'recover-unique') {
    const uniques = player.discard.filter((c) => getCardDef(c.defId).unique);
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">Millennium Falcon</h2>
          <p className="modal-subtitle">{prompt.reason}</p>
          <div className="sw-modal-card-grid">
            {uniques.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="hand"
                onClick={() => commitMove((s) => resolveRecoverUnique(s, c.uid), false)}
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveRecoverUnique(s, null), false)}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'destroy-enemy-ship') {
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">{prompt.sourceName}</h2>
          <p className="modal-subtitle">Choose an enemy Capital Ship to destroy immediately:</p>
          <div className="sw-modal-card-grid">
            {opp.capitalShips.map((ship) => (
              <DeckCardView
                key={ship.uid}
                instance={ship}
                variant="enemy-ship"
                canAttackShip
                damagePreview="INSTANT DESTROY"
                onClick={() => commitMove((s) => resolveDestroyEnemyShip(s, ship.uid), false)}
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'jawa-buy-discard') {
    const eligible = state.galaxyDiscard.filter((c) => {
      const d = getCardDef(c.defId);
      return (d.affiliation === prompt.faction || d.affiliation === 'neutral') && d.cost <= prompt.maxCost;
    });
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">Jawa Scavenger Salvage</h2>
          <p className="modal-subtitle">Choose a card (cost {prompt.maxCost} or less) from the Galaxy Discard:</p>
          <div className="sw-modal-card-grid">
            {eligible.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="hand"
                onClick={() => commitMove((s) => resolveJawaBuyDiscard(s, c.uid), false)}
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveJawaBuyDiscard(s, null), false)}
            >
              Skip
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (prompt.type === 'exile-galaxy-row') {
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">{prompt.sourceName}: Clear Galaxy Row</h2>
          <p className="modal-subtitle">Choose a card in the Galaxy Row to discard and replace:</p>
          <div className="sw-modal-card-grid">
            {state.galaxyRow.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="hand"
                onClick={() => commitMove((s) => resolveExileGalaxyRow(s, c.uid), false)}
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
          <div className="sw-modal-footer">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => commitMove((s) => resolveExileGalaxyRow(s, null), false)}
            >
              Skip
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
  } else {
    title = `Exiled Cards (${state.exiled.length})`;
    cards = [...state.exiled].reverse();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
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
