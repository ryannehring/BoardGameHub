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
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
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
import { SeedBadge, SeedInputRow } from '../../hub/SeedControls';
import { useLanRoom } from '../../hub/useLanRoom';
import { takeAiStep } from './ai';
import { BaseCardView, DeckCardView, FactionEmblem, ForceTrackBar, PlanetOrb } from './CardView';
import { BASES, CARDS, getBaseDef, getCardDef, otherFaction } from './data';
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
import type {
  BaseDef,
  CardDef,
  CardInstance,
  Faction,
  MatchSettings,
  StarWarsDeckState,
} from './types';
import './starWarsDeckbuilding.css';

type SetupMode = 'ai' | 'local' | 'lan';

type InspectedTarget =
  | { kind: 'card'; def: CardDef; instance?: CardInstance }
  | { kind: 'base'; def: BaseDef }
  | null;

type PileViewKind = 'my-discard' | 'my-deck' | 'opp-discard' | 'galaxy-discard' | 'exiled' | null;

export const StarWarsDeckbuildingApp: React.FC<GameAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const [gameState, setGameState] = useState<StarWarsDeckState | null>(null);
  const [undoStack, setUndoStack] = useState<StarWarsDeckState[]>([]);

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
  const [inspected, setInspected] = useState<InspectedTarget>(null);
  const [expanded, setExpanded] = useState<InspectedTarget>(null);
  const [pileView, setPileView] = useState<PileViewKind>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [rulesTab, setRulesTab] = useState<'rules' | 'cards' | 'bases'>('rules');
  const [cardFilter, setCardFilter] = useState<'all' | 'empire' | 'rebel' | 'neutral'>('all');
  const [multiSelectUids, setMultiSelectUids] = useState<string[]>([]);
  const [failedDiscardUrl, setFailedDiscardUrl] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExpanded(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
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

  // AI step timer (runs smoothly step-by-step when active player is AI)
  const aiTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (!gameState || gameState.winner || isLan) return;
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
  }, [gameState, isLan]);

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
    setUndoStack([]);
    setSelectedAttackers([]);
    setPrivacyHandoffFor(null);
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
  };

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
    if (!gameState || gameState.winner) return false;
    const actingFaction = gameState.prompt ? gameState.prompt.faction : gameState.activeFaction;
    const actingPlayer = getPlayer(gameState, actingFaction);
    if (actingPlayer.isAI) return false;
    if (isLan) {
      return lan.controlledPlayerId === actingFaction;
    }
    return privacyHandoffFor === null;
  }, [gameState, isLan, lan.controlledPlayerId, privacyHandoffFor]);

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
        <div className="setup-container" style={{ maxWidth: 820 }}>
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
            <p>Share room code <strong>{lan.roomId}</strong> on your local network. Choose Empire or Rebels and ready up.</p>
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
              <div className="sw-faction-pick-row">
                <button
                  type="button"
                  className={`sw-faction-btn empire ${myFaction === 'empire' ? 'active' : ''}`}
                  disabled={takenFactions.has('empire')}
                  onClick={() =>
                    lan.updateMember({ meta: { faction: 'empire' }, uniqueMetaKey: 'faction' })
                  }
                >
                  <FactionEmblem affiliation="empire" size={18} />
                  <span>Galactic Empire (First Turn)</span>
                </button>
                <button
                  type="button"
                  className={`sw-faction-btn rebel ${myFaction === 'rebel' ? 'active' : ''}`}
                  disabled={takenFactions.has('rebel')}
                  onClick={() =>
                    lan.updateMember({ meta: { faction: 'rebel' }, uniqueMetaKey: 'faction' })
                  }
                >
                  <FactionEmblem affiliation="rebel" size={18} />
                  <span>Rebel Alliance (Starts with Force)</span>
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
              onClick={() => setShowRulesModal(true)}
            >
              <BookOpen size={14} /> Rules &amp; 90-Card Catalog
            </button>
          </div>

          <div className="sw-hero">
            <div className="sw-hero-kicker">ORIGINAL TRILOGY CORE SET · 20 BASES · 90 GALAXY CARDS</div>
            <h1>STAR WARS: THE DECKBUILDING GAME</h1>
            <p>
              Command the <strong>Galactic Empire</strong> or the <strong>Rebel Alliance</strong>.
              Build your deck from the shared Galaxy Row, contest the Balance of the Force, deploy
              Capital Ships, sabotage enemy reinforcements, and destroy 3 enemy Bases to win!
            </p>
          </div>

          <div className="sw-mode-tabs">
            <button
              type="button"
              className={`sw-mode-tab ${setupMode === 'ai' ? 'active' : ''}`}
              onClick={() => setSetupMode('ai')}
            >
              <Bot size={16} /> Solo vs AI
            </button>
            <button
              type="button"
              className={`sw-mode-tab ${setupMode === 'local' ? 'active' : ''}`}
              onClick={() => setSetupMode('local')}
            >
              <Users size={16} /> Local Pass-and-Play (2P)
            </button>
            <button
              type="button"
              className={`sw-mode-tab ${setupMode === 'lan' ? 'active' : ''}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={16} /> LAN Multiplayer (2P)
            </button>
          </div>

          {lan.error && <div className="room-action-error">{lan.error}</div>}

          <div className="dash-card-panel sw-setup-card">
            {setupMode === 'ai' && (
              <>
                <h3 className="sw-panel-heading">Choose Your Side</h3>
                <div className="sw-faction-pick-row">
                  <button
                    type="button"
                    className={`sw-faction-btn empire ${humanFaction === 'empire' ? 'active' : ''}`}
                    onClick={() => setHumanFaction('empire')}
                  >
                    <FactionEmblem affiliation="empire" size={22} />
                    <div>
                      <strong>Galactic Empire</strong>
                      <small>Takes Turn 1 · Starts on Lothal · Heavy Capital Ships &amp; Vader</small>
                    </div>
                  </button>
                  <button
                    type="button"
                    className={`sw-faction-btn rebel ${humanFaction === 'rebel' ? 'active' : ''}`}
                    onClick={() => setHumanFaction('rebel')}
                  >
                    <FactionEmblem affiliation="rebel" size={22} />
                    <div>
                      <strong>Rebel Alliance</strong>
                      <small>Starts with Max Force (+3) · Starts on Dantooine · Heroes &amp; Sabotage</small>
                    </div>
                  </button>
                </div>

                <div className="sw-input-grid">
                  <label className="sw-field">
                    <span>Your Commander Name</span>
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
                <h3 className="sw-panel-heading">Local 2-Player Commanders</h3>
                <div className="sw-input-grid">
                  <label className="sw-field">
                    <span>Galactic Empire (First Turn)</span>
                    <input value={empireName} onChange={(e) => setEmpireName(e.target.value)} />
                  </label>
                  <label className="sw-field">
                    <span>Rebel Alliance (Starts with Force)</span>
                    <input value={rebelName} onChange={(e) => setRebelName(e.target.value)} />
                  </label>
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
                <h3 className="sw-panel-heading">Match Options</h3>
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
                      <option value="full">Full Galaxy (All 10 Bases per Faction)</option>
                      <option value="starter">Core Starter Pool (5 Bases per Faction)</option>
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
                  <button type="button" className="btn btn-primary sw-start-btn" onClick={() => startOfflineGame(false)}>
                    <Play size={16} /> Start Match
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {showRulesModal && (
          <RulesAndCatalogModal
            tab={rulesTab}
            setTab={setRulesTab}
            cardFilter={cardFilter}
            setCardFilter={setCardFilter}
            onExpand={(target) => setExpanded(target)}
            onClose={() => setShowRulesModal(false)}
          />
        )}
        {expanded && (
          <ExpandedCardModal target={expanded} onClose={() => setExpanded(null)} />
        )}
      </div>
    );
  }

  // === ACTIVE GAME TABLE ===
  const myFaction = viewerFaction;
  const oppFaction = otherFaction(myFaction);
  const myPlayer = getPlayer(gameState, myFaction);
  const oppPlayer = getPlayer(gameState, oppFaction);
  const isMyTurn = gameState.activeFaction === myFaction && canActNow;
  const activePlayer = getPlayer(gameState, gameState.activeFaction);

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

  const myBaseAbility = isMyTurn ? getBaseAbilityAvailability(gameState) : { hasAbility: false, canUse: false, label: '' };
  const attackVerb = myFaction === 'empire' ? 'Bounty' : 'Sabotage';
  const canPlayAnySimple =
    isMyTurn &&
    !gameState.prompt &&
    myPlayer.hand.some((c) => getCardDef(c.defId).effect !== 'choice-inquisitor');

  const handCount = myPlayer.hand.length;

  const topDiscard =
    myPlayer.discard.length > 0 ? myPlayer.discard[myPlayer.discard.length - 1] : null;
  const topDiscardDef = topDiscard ? getCardDef(topDiscard.defId) : null;
  const showDiscardImg = Boolean(
    topDiscardDef?.imageUrl && failedDiscardUrl !== topDiscardDef.imageUrl
  );

  return (
    <div className="app-shell sw-table-shell">
      {/* === TOP COMMAND BAR === */}
      <header className="top-bar sw-topbar">
        <div className="top-bar-brand">
          <h1 className="top-bar-title">STAR WARS: DECKBUILDING</h1>
          <span className="turn-badge">Turn {gameState.turn}</span>
          <span className={`sw-active-pill is-${gameState.activeFaction}`}>
            <FactionEmblem affiliation={gameState.activeFaction} size={13} />
            {activePlayer.name}
            {activePlayer.isAI ? ' (AI thinking…)' : "'s Turn"}
          </span>
        </div>

        <div className="hud-metrics">
          <SeedBadge seed={gameState.seed} />
          <GameMenu
            theme="galactic"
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
              {
                id: 'rules',
                label: 'Rules & Card Reference',
                icon: <BookOpen size={15} />,
                onClick: () => setShowRulesModal(true),
              },
            ]}
            onNewGame={handleBackToSetup}
            newGameLabel={isLan ? 'Leave room' : 'New game'}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      {/* === BALANCE OF THE FORCE TRACK === */}
      <ForceTrackBar forceTrack={gameState.forceTrack} activeFaction={gameState.activeFaction} />

      {/* === MAIN TABLE + SIDEBAR === */}
      <div className="sw-main-layout">
        <main className="sw-board-column">
          {/* 1. OPPONENT ROW */}
          <section className="sw-zone sw-zone-opponent">
            <div className="sw-zone-row">
              <BaseCardView
                baseState={oppPlayer.activeBase}
                faction={oppFaction}
                playerName={oppPlayer.name}
                destroyedCount={oppPlayer.destroyedBaseIds.length}
                basesToWin={gameState.settings.basesToWin}
                isOpponent
                canAttackBase={isMyTurn && !gameState.prompt && selectedAttackForBase > 0 && oppPlayer.activeBase !== null}
                attackPreview={selectedAttackForBase}
                shipsBlocking={oppPlayer.capitalShips.length}
                onAttackBase={() => {
                  commitMove((s) =>
                    attackOpponent(s, selectedAttackers.length > 0 ? selectedAttackers : undefined)
                  );
                  setSelectedAttackers([]);
                }}
                onInspectBase={(def) => setInspected({ kind: 'base', def })}
                onExpandBase={(def) => setExpanded({ kind: 'base', def })}
              />

              <div className="sw-ships-strip">
                <div className="sw-strip-header">
                  <span>
                    <Shield size={12} /> Enemy Capital Ships ({oppPlayer.capitalShips.length})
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
                  <div className="sw-empty-slot">No enemy Capital Ships defending the Base.</div>
                ) : (
                  <div className="sw-cards-row">
                    {oppPlayer.capitalShips.map((ship) => {
                      const canHit = isMyTurn && !gameState.prompt && selectedAttackForBase > 0;
                      return (
                        <DeckCardView
                          key={ship.uid}
                          instance={ship}
                          variant="enemy-ship"
                          canAttackShip={canHit}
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
                                }
                              : undefined
                          }
                          onInspect={(def, inst) => setInspected({ kind: 'card', def, instance: inst })}
                          onExpand={(def, inst) => setExpanded({ kind: 'card', def, instance: inst })}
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
              {gameState.turnPool.nextBuyToHand && (
                <span className="sw-buff-pill">Next buy → Hand!</span>
              )}
              {gameState.turnPool.nextBuyToTop && (
                <span className="sw-buff-pill">Next buy → Top of Deck!</span>
              )}
            </div>

            <div className="sw-galaxy-grid">
              {gameState.galaxyRow.map((card) => {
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
                  <DeckCardView
                    key={card.uid}
                    instance={card}
                    variant="galaxy"
                    effectiveCost={effCost}
                    canBuy={canBuy}
                    canAttackRow={canAtk}
                    attackVerb={attackVerb}
                    onBuy={
                      isBuyableFaction
                        ? () => commitMove((s) => purchaseGalaxyCard(s, card.uid), false)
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
                          }
                        : undefined
                    }
                    onInspect={(d, inst) => setInspected({ kind: 'card', def: d, instance: inst })}
                    onExpand={(d, inst) => setExpanded({ kind: 'card', def: d, instance: inst })}
                  />
                );
              })}

              {/* Outer Rim Pilot Stack */}
              <div className="sw-pilot-stack-wrap">
                <DeckCardView
                  def={getCardDef('neu-outer-rim-pilot')}
                  variant="galaxy"
                  canBuy={isMyTurn && canPurchaseOuterRimPilot(gameState)}
                  onBuy={() => commitMove((s) => purchaseOuterRimPilot(s))}
                  onInspect={(d) => setInspected({ kind: 'card', def: d })}
                  onExpand={(d) => setExpanded({ kind: 'card', def: d })}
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
              <BaseCardView
                baseState={myPlayer.activeBase}
                faction={myFaction}
                playerName={myPlayer.name}
                destroyedCount={myPlayer.destroyedBaseIds.length}
                basesToWin={gameState.settings.basesToWin}
                isOpponent={false}
                abilityLabel={myBaseAbility.hasAbility ? myBaseAbility.label : undefined}
                abilityEnabled={myBaseAbility.canUse}
                abilityReason={myBaseAbility.reason}
                onActivateBase={() => commitMove((s) => activateBaseAbility(s))}
                onInspectBase={(def) => setInspected({ kind: 'base', def })}
                onExpandBase={(def) => setExpanded({ kind: 'base', def })}
              />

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
                          : 'Click cards to pick attackers, or click a target to auto-commit'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={selectedAttackers.length > 0 ? () => setSelectedAttackers([]) : selectAllAttackers}
                      >
                        {selectedAttackers.length > 0 ? 'Clear Selection' : 'Select All'}
                      </button>
                    </div>
                  )}
                </div>

                {myPlayer.capitalShips.length === 0 && myPlayer.inPlay.length === 0 ? (
                  <div className="sw-empty-slot">
                    Play cards from your hand below to generate Resources, Force, and Attack power.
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
                          onInspect={(d, inst) => setInspected({ kind: 'card', def: d, instance: inst })}
                          onExpand={(d, inst) => setExpanded({ kind: 'card', def: d, instance: inst })}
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
                          onInspect={(d, inst) => setInspected({ kind: 'card', def: d, instance: inst })}
                          onExpand={(d, inst) => setExpanded({ kind: 'card', def: d, instance: inst })}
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
                >
                  <Flame size={13} /> Play All
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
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
                className={`sw-pile-stack sw-pile-deck sw-aff-${myFaction} ${
                  myPlayer.deck.length === 0
                    ? 'is-empty'
                    : myPlayer.deck.length > 4
                    ? 'is-thick'
                    : myPlayer.deck.length > 1
                    ? 'is-layered'
                    : ''
                }`}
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
                  expanded?.kind === 'card' && expanded.instance?.uid === card.uid
                }
                isPlayable={() => isMyTurn && !gameState.prompt}
                isDim={() => !(isMyTurn && !gameState.prompt)}
                getSlotClassName={(card) => {
                  const def = getCardDef(card.defId);
                  return `sw-fan-slot ${def.type === 'capital-ship' ? 'is-ship' : 'is-unit'}`;
                }}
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
                      onInspect={(d, inst) =>
                        setInspected({ kind: 'card', def: d, instance: inst })
                      }
                      onExpand={(d, inst) =>
                        setExpanded({ kind: 'card', def: d, instance: inst })
                      }
                    />
                  );
                }}
              />

              {/* Right Flanking Stack: Discard Pile */}
              <button
                type="button"
                className={`sw-pile-stack sw-pile-discard sw-aff-${myFaction} ${
                  myPlayer.discard.length === 0
                    ? 'is-empty'
                    : myPlayer.discard.length > 4
                    ? 'is-thick'
                    : myPlayer.discard.length > 1
                    ? 'is-layered'
                    : ''
                }`}
                onClick={() => setPileView('my-discard')}
                onMouseEnter={() => {
                  if (topDiscard && topDiscardDef) {
                    setInspected({ kind: 'card', def: topDiscardDef, instance: topDiscard });
                  }
                }}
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

        {/* === RIGHT SIDEBAR: INSPECTOR & BATTLE LOG === */}
        <aside className="right-sidebar sw-sidebar">
          <div className="sidebar-section sw-inspector-section">
            <div className="sidebar-section-title">
              <span>Tactical Inspector</span>
              {inspected && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="sw-clear-inspect"
                    onClick={() => setExpanded(inspected)}
                    title="Expand full-size card"
                  >
                    <ZoomIn size={12} /> Expand
                  </button>
                  <button
                    type="button"
                    className="sw-clear-inspect"
                    onClick={() => setInspected(null)}
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
            {!inspected ? (
              <p className="sw-inspector-placeholder">
                Hover any Card or Base to preview, or click its <ZoomIn size={11} style={{ verticalAlign: 'middle' }} /> Expand button for the full printed card.
              </p>
            ) : inspected.kind === 'base' ? (
              <div className="sw-inspect-detail">
                {inspected.def.imageUrl && (
                  <img
                    src={inspected.def.imageUrl}
                    alt={inspected.def.name}
                    className="sw-inspect-thumb is-landscape"
                    onClick={() => setExpanded(inspected)}
                  />
                )}
                <div className="sw-inspect-head">
                  <PlanetOrb base={inspected.def} size={32} />
                  <div>
                    <strong>{inspected.def.name}</strong>
                    <div className="sw-inspect-sub">
                      {inspected.def.faction === 'empire' ? 'Imperial Base' : 'Rebel Base'} · {inspected.def.hp} HP
                    </div>
                  </div>
                </div>
                <p className="sw-inspect-text">{inspected.def.abilityText}</p>
              </div>
            ) : (
              <div className="sw-inspect-detail">
                {inspected.def.imageUrl && (
                  <img
                    src={inspected.def.imageUrl}
                    alt={inspected.def.name}
                    className={`sw-inspect-thumb ${inspected.def.type === 'capital-ship' ? 'is-landscape' : 'is-portrait'}`}
                    onClick={() => setExpanded(inspected)}
                  />
                )}
                <div className="sw-inspect-head">
                  <FactionEmblem affiliation={inspected.def.affiliation} size={18} />
                  <div>
                    <strong>
                      {inspected.def.unique ? '★ ' : ''}
                      {inspected.def.name}
                    </strong>
                    <div className="sw-inspect-sub">
                      {inspected.def.type === 'capital-ship' ? 'Capital Ship' : 'Unit'} ·{' '}
                      {inspected.def.traits.join(', ')}
                    </div>
                  </div>
                </div>
                <div className="sw-card-stats" style={{ margin: '6px 0' }}>
                  {inspected.def.cost > 0 && (
                    <span className="sw-stat sw-stat-res">Cost {inspected.def.cost}</span>
                  )}
                  {inspected.def.attack > 0 && (
                    <span className="sw-stat sw-stat-atk">Atk {inspected.def.attack}</span>
                  )}
                  {inspected.def.resources > 0 && (
                    <span className="sw-stat sw-stat-res">Res {inspected.def.resources}</span>
                  )}
                  {inspected.def.force > 0 && (
                    <span className="sw-stat sw-stat-force">Force {inspected.def.force}</span>
                  )}
                  {inspected.def.hp && (
                    <span className="sw-stat sw-stat-hp">HP {inspected.def.hp}</span>
                  )}
                </div>
                <p className="sw-inspect-text">{inspected.def.abilityText}</p>
                {inspected.def.targetValue !== undefined && inspected.def.reward && (
                  <div className="sw-inspect-bounty">
                    Galaxy Row Target: <strong>{inspected.def.targetValue}</strong> → Reward:{' '}
                    <strong>{inspected.def.reward.summary}</strong>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="log-box">
            <div className="sidebar-section-title">
              <span>Galactic Battle Log</span>
              <span>{gameState.log.length}</span>
            </div>
            <div className="log-list">
              {gameState.log.map((entry) => (
                <div
                  key={entry.id}
                  className={`log-item sw-log-${entry.faction} sw-log-cat-${entry.category}`}
                >
                  <span className="sw-log-turn">T{entry.turn}</span> {entry.text}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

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
          onExpand={(target) => setExpanded(target)}
        />
      )}

      {/* === PILE INSPECTOR MODAL === */}
      {pileView && (
        <PileInspectorModal
          kind={pileView}
          state={gameState}
          myFaction={myFaction}
          onExpand={(target) => setExpanded(target)}
          onClose={() => setPileView(null)}
        />
      )}

      {/* === RULES & CARD CATALOG MODAL === */}
      {showRulesModal && (
        <RulesAndCatalogModal
          tab={rulesTab}
          setTab={setRulesTab}
          cardFilter={cardFilter}
          setCardFilter={setCardFilter}
          onExpand={(target) => setExpanded(target)}
          onClose={() => setShowRulesModal(false)}
        />
      )}

      {/* === EXPANDED CARD / BASE ZOOM VIEWER === */}
      {expanded && (
        <ExpandedCardModal target={expanded} onClose={() => setExpanded(null)} />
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
  onExpand: (target: NonNullable<InspectedTarget>) => void;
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
                      title={`Expand ${def.name}`}
                    >
                      <img src={def.imageUrl} alt={def.name} className="sw-base-choice-img" />
                      <button
                        type="button"
                        className="sw-expand-btn"
                        aria-label={`Expand ${def.name}`}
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
            <DeckCardView instance={prompt.card} variant="hand" />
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
                onClick={() => commitMove((s) => resolveDestroyEnemyShip(s, ship.uid), false)}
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
  onExpand: (target: NonNullable<InspectedTarget>) => void;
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
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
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

const RulesAndCatalogModal: React.FC<{
  tab: 'rules' | 'cards' | 'bases';
  setTab: (t: 'rules' | 'cards' | 'bases') => void;
  cardFilter: 'all' | 'empire' | 'rebel' | 'neutral';
  setCardFilter: (f: 'all' | 'empire' | 'rebel' | 'neutral') => void;
  onExpand: (target: NonNullable<InspectedTarget>) => void;
  onClose: () => void;
}> = ({ tab, setTab, cardFilter, setCardFilter, onExpand, onClose }) => {
  const filteredCards = CARDS.filter((c) => cardFilter === 'all' || c.affiliation === cardFilter);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 960 }} onClick={(e) => e.stopPropagation()}>
        <div className="sw-modal-header-row">
          <h2 className="modal-title">Rules &amp; Galactic Database</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="sw-mode-tabs" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`sw-mode-tab ${tab === 'rules' ? 'active' : ''}`}
            onClick={() => setTab('rules')}
          >
            Quick Rules
          </button>
          <button
            type="button"
            className={`sw-mode-tab ${tab === 'bases' ? 'active' : ''}`}
            onClick={() => setTab('bases')}
          >
            All 20 Bases
          </button>
          <button
            type="button"
            className={`sw-mode-tab ${tab === 'cards' ? 'active' : ''}`}
            onClick={() => setTab('cards')}
          >
            Card Catalog ({CARDS.length} unique)
          </button>
        </div>

        {tab === 'rules' && (
          <div className="sw-rules-content">
            <div className="sw-rule-block">
              <h4>Objective</h4>
              <p>
                Be the first commander to destroy <strong>3 enemy Bases</strong> (or 4 in Extended mode).
                The Galactic Empire takes Turn 1; the Rebel Alliance begins with the Balance of the Force at maximum (+3).
              </p>
            </div>
            <div className="sw-rule-block">
              <h4>Balance of the Force</h4>
              <p>
                The Force track has 7 spaces (-3 Empire to +3 Rebel). Playing Force cards pulls the marker toward your side.
                Whenever the marker is on your side (1–3), <strong>the Force is with you</strong>, unlocking bonus card effects.
                If you start your turn at maximum (3), you gain <strong>+1 Resource</strong>.
              </p>
            </div>
            <div className="sw-rule-block">
              <h4>Galaxy Row: Buy vs Bounty Hunt / Sabotage</h4>
              <p>
                Spend Resources to buy your faction&apos;s cards or Neutral cards (and Outer Rim Pilots for 2 Resources).
                Use ready <strong>Units</strong> (not Capital Ships) to attack opposing-faction cards in the Galaxy Row!
                If committed Attack ≥ Target Value, the card is discarded, replaced, and you claim its printed <strong>Reward</strong>.
              </p>
            </div>
            <div className="sw-rule-block">
              <h4>Capital Ships &amp; Base Assaults</h4>
              <p>
                Capital Ships remain in play between turns, generate Resources &amp; Attack each turn, and absorb all incoming
                attack damage before your Base can be hit. Excess damage from destroying a Capital Ship overflows directly onto
                the next Capital Ship or Base!
              </p>
            </div>
          </div>
        )}

        {tab === 'bases' && (
          <div className="sw-base-choice-grid">
            {BASES.map((base) => (
              <div key={base.id} className={`sw-base-choice-card sw-aff-${base.faction}`}>
                {base.imageUrl && (
                  <div
                    className="sw-base-choice-img-wrap"
                    onClick={() => onExpand({ kind: 'base', def: base })}
                    title={`Expand ${base.name}`}
                  >
                    <img src={base.imageUrl} alt={base.name} className="sw-base-choice-img" />
                    <button
                      type="button"
                      className="sw-expand-btn"
                      aria-label={`Expand ${base.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onExpand({ kind: 'base', def: base });
                      }}
                    >
                      <ZoomIn size={13} />
                    </button>
                  </div>
                )}
                <div className="sw-base-choice-head">
                  <PlanetOrb base={base} size={32} />
                  <div>
                    <strong>{base.name}</strong>
                    <span className="sw-base-hp-badge">
                      {base.faction === 'empire' ? 'Empire' : 'Rebel'} · {base.hp} HP
                    </span>
                  </div>
                </div>
                <p>{base.abilityText}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'cards' && (
          <>
            <div className="sw-filter-row">
              {(['all', 'empire', 'rebel', 'neutral'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`btn btn-sm ${cardFilter === f ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setCardFilter(f)}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="sw-modal-card-grid">
              {filteredCards.map((def) => (
                <DeckCardView
                  key={def.id}
                  def={def}
                  variant="galaxy"
                  onExpand={(d) => onExpand({ kind: 'card', def: d })}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const ExpandedCardModal: React.FC<{
  target: NonNullable<InspectedTarget>;
  onClose: () => void;
}> = ({ target, onClose }) => {
  const [fullFace, setFullFace] = useState(false);
  const isBase = target.kind === 'base';
  const isLandscape = isBase || target.def.type === 'capital-ship';
  const imageUrl = target.def.imageUrl;
  const title = target.def.name;

  return (
    <div className="modal-backdrop sw-zoom-backdrop" onClick={onClose}>
      <div
        className={`modal-card sw-zoom-modal ${fullFace ? 'is-full-face' : ''} ${
          isLandscape ? 'is-landscape' : 'is-portrait'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sw-zoom-topbar">
          <div className="sw-zoom-title">
            <FactionEmblem
              affiliation={isBase ? target.def.faction : target.def.affiliation}
              size={18}
            />
            <strong>{title}</strong>
            <span className="sw-zoom-type-pill">
              {isBase
                ? `${target.def.faction === 'empire' ? 'Imperial' : 'Rebel'} Base`
                : target.def.type === 'capital-ship'
                ? 'Capital Ship'
                : 'Unit'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {imageUrl && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setFullFace((v) => !v)}
              >
                {fullFace ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                {fullFace ? 'Show Stats' : 'Full Card'}
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className={`sw-zoom-body ${fullFace ? 'is-full-face' : ''}`}>
          {imageUrl && (
            <div className="sw-zoom-image-pane">
              <img
                src={imageUrl}
                alt={`Printed card face for ${title}`}
                className={`sw-zoom-card-img ${isLandscape ? 'is-landscape' : 'is-portrait'}`}
              />
            </div>
          )}

          {!fullFace && (
            <div className="sw-zoom-details-pane">
              {isBase ? (
                <>
                  <div className="sw-card-stats" style={{ marginBottom: 10 }}>
                    <span className="sw-stat sw-stat-hp">HP {target.def.hp}</span>
                    {target.def.isStarting && (
                      <span className="sw-stat sw-stat-res">Starting Base</span>
                    )}
                  </div>
                  <p className="sw-zoom-ability">{target.def.abilityText}</p>
                </>
              ) : (
                <>
                  <div className="sw-zoom-traits">
                    {target.def.unique ? '★ Unique · ' : ''}
                    {target.def.traits.join(' · ')}
                  </div>
                  <div className="sw-card-stats" style={{ margin: '10px 0' }}>
                    {target.def.cost > 0 && (
                      <span className="sw-stat sw-stat-res">Cost {target.def.cost}</span>
                    )}
                    {target.def.attack > 0 && (
                      <span className="sw-stat sw-stat-atk">Attack {target.def.attack}</span>
                    )}
                    {target.def.resources > 0 && (
                      <span className="sw-stat sw-stat-res">Resources {target.def.resources}</span>
                    )}
                    {target.def.force > 0 && (
                      <span className="sw-stat sw-stat-force">Force {target.def.force}</span>
                    )}
                    {target.def.hp && (
                      <span className="sw-stat sw-stat-hp">Ship HP {target.def.hp}</span>
                    )}
                  </div>
                  <p className="sw-zoom-ability">{target.def.abilityText}</p>
                  {target.def.targetValue !== undefined && target.def.reward && (
                    <div className="sw-inspect-bounty" style={{ marginTop: 12 }}>
                      Galaxy Row Target: <strong>{target.def.targetValue}</strong> → Reward:{' '}
                      <strong>{target.def.reward.summary}</strong>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
