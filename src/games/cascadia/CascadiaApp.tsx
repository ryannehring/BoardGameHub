import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Eye,
  Keyboard,
  RotateCcw,
  RotateCw,
  ScrollText,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { generateNumericRoomCode } from '../../hub/lanNetwork';
import { resolveGameSeed } from '../../hub/random';
import { SeedInputRow } from '../../hub/SeedControls';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone } from '../../hub/useViewport';
import { ALL_ANIMALS, ALL_HABITATS, ANIMAL_META, CASCADIA_ASSETS, HABITAT_META } from './assets';
import { chooseCascadiaAiAction } from './ai';
import { CascadiaBoard } from './CascadiaBoard';
import { CascadiaHelpCard, type CascadiaInspectTarget } from './CascadiaHelpCard';
import { CascadiaPhone } from './CascadiaPhone';
import { CASCADIA_SEAT_COLORS, HABITAT_TILES, getScoringCard } from './data';
import {
  applyCascadiaAction,
  createCascadiaGame,
  describeScoringConfig,
  getLegalTileCoords,
  getLegalTokenCoords,
  getMarketOverpopulation,
  largestHabitatCorridor,
  scoreAnimal,
} from './engine';
import type {
  Animal,
  AxialCoord,
  CascadiaAction,
  CascadiaScoringConfig,
  CascadiaSeatConfig,
  CascadiaState,
  ScoringVariant,
} from './types';
import './cascadia.css';

const CASCADIA_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '4'], label: 'Draft market pair 1–4' },
  { keys: ['Q', 'E'], label: 'Rotate drafted tile counter-clockwise / clockwise' },
  { keys: ['R'], label: 'Rotate drafted tile clockwise' },
  { keys: ['Enter'], label: 'Confirm pending tile placement' },
  { keys: ['G'], label: 'Open Rules & Official Scorepad' },
  { keys: ['L'], label: 'Toggle Chronicle log drawer' },
  { keys: ['P'], label: 'Peek Board during cutscene' },
  { keys: ['Esc'], label: 'Cancel selection or close dialog' },
  { keys: ['?'], label: 'Show this hotkeys guide' },
];

const CASCADIA_SETUP_WAVES = [
  { id: 'board', label: 'Setting starter habitats...', delayMs: 0 },
  { id: 'market', label: 'Dealing market tiles & wildlife...', delayMs: 320 },
  { id: 'cards', label: 'Revealing scoring goals...', delayMs: 640 },
];

export const CascadiaApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const isPhone = useIsPhone();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('cascadia');

  // Setup state
  const [mode, setMode] = useState<'solo' | 'ai' | 'local' | 'lan'>('ai');
  const [playerCount, setPlayerCount] = useState<number>(2);
  const [aiDifficulty, setAiDifficulty] = useState<'casual' | 'sharp'>('sharp');
  const [scoringMode, setScoringMode] = useState<CascadiaScoringConfig['mode']>('starterA');
  const [customCards, setCustomCards] = useState<Record<Animal, ScoringVariant>>({
    bear: 'A',
    elk: 'B',
    salmon: 'C',
    hawk: 'D',
    fox: 'A',
  });
  const [seedInput, setSeedInput] = useState('');
  const [gameState, setGameState] = useState<CascadiaState | null>(null);
  const [lanPlayerName, setLanPlayerName] = useState('Player');

  // LAN sync
  const lan = useLanRoom<CascadiaState>({
    gameType: 'cascadia',
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGameState,
    onStateSync: (synced) => setGameState(synced),
  });
  useSeedForOneGame(gameState, lan.roomId, setSeedInput);
  const state = gameState;
  const isLan = Boolean(lan.roomId);
  const isHost = !isLan || lan.lobby?.hostClientId === lan.clientId;

  // Interactive selection UI state
  const [pendingSpot, setPendingSpot] = useState<AxialCoord | null>(null);
  const [pendingRotation, setPendingRotation] = useState<number>(0);
  const [selectedTileSlot, setSelectedTileSlot] = useState<number | null>(null);
  const [selectedTokenSlot, setSelectedTokenSlot] = useState<number | null>(null);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [wipeSlots, setWipeSlots] = useState<number[]>([]);
  const [viewingPlayerIdx, setViewingPlayerIdx] = useState<number | null>(null);

  // Overlays & HUD state
  const [inspectTarget, setInspectTarget] = useState<CascadiaInspectTarget | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [cutsceneDismissedId, setCutsceneDismissedId] = useState<number>(0);
  const [peeking, setPeeking] = useState(false);
  const [aiToast, setAiToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const prevLogLen = useRef(0);

  const setupAnim = useSetupChoreography({
    matchKey: state ? `${state.seed}-${state.players.length}` : null,
    waves: CASCADIA_SETUP_WAVES,
    enabled: Boolean(state && state.round === 1 && state.phase === 'playing'),
  });

  // Determine which seat the human controls
  const mySeatIndex = useMemo(() => {
    if (!state) return 0;
    if (isLan && lan.controlledPlayerId) {
      const idx = state.players.findIndex((p) => p.id === lan.controlledPlayerId);
      if (idx >= 0) return idx;
    }
    if (mode === 'local') return state.activePlayerIndex;
    const firstHuman = state.players.findIndex((p) => !p.isAi);
    return firstHuman >= 0 ? firstHuman : 0;
  }, [state, isLan, lan.controlledPlayerId, mode]);

  const activePlayer = state ? state.players[state.activePlayerIndex] : null;
  const me = state ? state.players[mySeatIndex] : null;
  const isMyTurn = Boolean(state && activePlayer && state.phase === 'playing' && state.activePlayerIndex === mySeatIndex && !activePlayer.isAi);

  // Reset transient turn selection when step changes
  useEffect(() => {
    setPendingSpot(null);
    setPendingRotation(0);
    setSelectedTileSlot(null);
    setSelectedTokenSlot(null);
    setWipeOpen(false);
    setWipeSlots([]);
    setErrorMsg(null);
  }, [state?.activePlayerIndex, state?.turnStep, state?.round]);

  // Surface non-blocking AI turn toast
  useEffect(() => {
    if (!state) return;
    if (state.log.length > prevLogLen.current) {
      const latest = state.log[state.log.length - 1];
      const actor = state.players.find((p) => p.id === latest.playerId);
      if (actor?.isAi && latest.playerId !== 'system') {
        setAiToast(`${latest.playerName} ${latest.text}`);
        const t = window.setTimeout(() => setAiToast((cur) => (cur === `${latest.playerName} ${latest.text}` ? null : cur)), 3400);
        prevLogLen.current = state.log.length;
        return () => window.clearTimeout(t);
      }
    }
    prevLogLen.current = state.log.length;
  }, [state?.log.length, state]);

  const dispatchAction = useCallback(
    (action: CascadiaAction) => {
      setErrorMsg(null);
      try {
        if (isLan) {
          lan.mutateShared((cur) => applyCascadiaAction(cur, action));
        } else {
          setGameState((cur) => (cur ? applyCascadiaAction(cur, action) : cur));
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Illegal action.');
      }
    },
    [isLan, lan]
  );

  // Host-only AI timer guard
  useEffect(() => {
    if (!state || state.phase !== 'playing' || !isHost || setupAnim.isAnimating) return;
    const cur = state.players[state.activePlayerIndex];
    if (!cur?.isAi) return;
    const timer = window.setTimeout(() => {
      const action = chooseCascadiaAiAction(state);
      dispatchAction(action);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [state, isHost, setupAnim.isAnimating, dispatchAction]);

  // Start local/solo/AI game
  const handleStartLocal = () => {
    const seed = resolveGameSeed(seedInput);
    const count = mode === 'solo' ? 1 : playerCount;
    const aiNames = ['River', 'Pine', 'Hawk'];
    const seats: CascadiaSeatConfig[] = Array.from({ length: count }, (_, idx) => {
      const isAi = mode === 'ai' && idx > 0;
      return {
        id: `p${idx}`,
        name: mode === 'local' ? `Player ${idx + 1}` : idx === 0 ? 'You' : aiNames[(idx - 1) % aiNames.length],
        color: CASCADIA_SEAT_COLORS[idx],
        isAi,
        aiDifficulty,
      };
    });
    const next = createCascadiaGame(seats, seed, scoringMode, customCards);
    setGameState(next);
    setCutsceneDismissedId(0);
    setViewingPlayerIdx(null);
    setLogOpen(false);
    setPeeking(false);
  };

  // Start LAN game
  const handleStartLan = async () => {
    const seed = resolveGameSeed(seedInput);
    const members = lan.lobby?.members ?? [];
    if (members.length === 0) return;
    const seats: CascadiaSeatConfig[] = members.map((m, idx) => ({
      id: `p${idx}`,
      name: m.name || `Player ${idx + 1}`,
      color: CASCADIA_SEAT_COLORS[idx % CASCADIA_SEAT_COLORS.length],
      isAi: false,
      aiDifficulty,
    }));
    const owners: Record<string, string> = {};
    members.forEach((m, idx) => { owners[`p${idx}`] = m.clientId; });
    const next = createCascadiaGame(seats, seed, scoringMode, customCards);
    await lan.startGame(next, owners);
  };

  // Active cutscene event (final scoring / keystone popup)
  const activeCutscene = useMemo(() => {
    if (!state?.lastEvent) return null;
    if (state.lastEvent.id <= cutsceneDismissedId) return null;
    if (!cutscenesEnabled && state.lastEvent.kind !== 'game-over') return null;
    return state.lastEvent;
  }, [state?.lastEvent, cutsceneDismissedId, cutscenesEnabled]);

  // Capture-phase hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.key === 'Escape') {
        if (peeking) { setPeeking(false); return; }
        if (inspectTarget) { setInspectTarget(null); return; }
        if (hotkeysOpen) { setHotkeysOpen(false); return; }
        if (logOpen) { setLogOpen(false); return; }
        if (activeCutscene && activeCutscene.kind !== 'game-over') {
          setCutsceneDismissedId(activeCutscene.id);
          return;
        }
        if (pendingSpot) { setPendingSpot(null); return; }
        if (wipeOpen) { setWipeOpen(false); setWipeSlots([]); return; }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '?') { setHotkeysOpen((v) => !v); return; }
      if (e.key.toLowerCase() === 'p' && activeCutscene) { setPeeking((v) => !v); return; }
      if (!state) return;
      if (e.key.toLowerCase() === 'g') { setInspectTarget((cur) => (cur?.kind === 'guide' ? null : { kind: 'guide' })); return; }
      if (e.key.toLowerCase() === 'l') { setLogOpen((v) => !v); return; }
      if (!isMyTurn) return;
      if (state.turnStep === 'draft' && ['1', '2', '3', '4'].includes(e.key) && !state.natureDecoupleActive && !wipeOpen) {
        const slot = Number(e.key) - 1;
        if (state.market[slot]?.tileDefId !== null && state.market[slot]?.token !== null) {
          dispatchAction({ type: 'draft-pair', tileSlot: slot, tokenSlot: slot });
        }
      }
      if (state.turnStep === 'place-tile') {
        if (e.key.toLowerCase() === 'q') setPendingRotation((r) => (r + 5) % 6);
        if (e.key.toLowerCase() === 'e' || e.key.toLowerCase() === 'r') setPendingRotation((r) => (r + 1) % 6);
        if (e.key === 'Enter' && pendingSpot) {
          dispatchAction({ type: 'place-tile', q: pendingSpot.q, r: pendingSpot.r, rotation: pendingRotation });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [state, isMyTurn, peeking, inspectTarget, hotkeysOpen, logOpen, activeCutscene, pendingSpot, pendingRotation, wipeOpen, dispatchAction]);

  // ── Setup / Lobby Screen ─────────────────────────────────────────────────
  if (!state) {
    return (
      <div
        className="cas-setup-root"
        style={{ backgroundImage: `linear-gradient(180deg, rgba(6,16,20,0.68), rgba(6,14,18,0.92)), url(${CASCADIA_ASSETS.tabletop})` }}
      >
        <div className="cas-setup-card">
          <div className="cas-setup-hero">
            <img src={CASCADIA_ASSETS.cover} alt="Cascadia" />
            <div>
              <span className="cas-eyebrow">Official Steam Workshop Edition</span>
              <h1>Cascadia</h1>
              <p>Build a harmonious Pacific Northwest habitat with real tiles, wooden wildlife tokens, and all 20 A–D + Family + Intermediate scoring cards.</p>
            </div>
          </div>

          <div className="cas-mode-tabs" role="tablist">
            {(
              [
                ['solo', 'Solo'],
                ['ai', 'vs AI'],
                ['local', 'Hot-Seat'],
                ['lan', 'LAN Room'],
              ] as const
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                className={`cas-mode-btn ${mode === m ? 'is-active' : ''}`}
                onClick={() => setMode(m)}
              >
                {lbl}
              </button>
            ))}
          </div>

          {mode !== 'lan' ? (
            <>
              <div className="cas-setup-grid">
                {mode !== 'solo' && (
                  <label className="cas-field">
                    <span>Players</span>
                    <div className="cas-seg">
                      {[2, 3, 4].map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={playerCount === n ? 'is-active' : ''}
                          onClick={() => setPlayerCount(n)}
                        >
                          {n}P
                        </button>
                      ))}
                    </div>
                  </label>
                )}

                {mode === 'ai' && (
                  <label className="cas-field">
                    <span>AI Difficulty</span>
                    <div className="cas-seg">
                      {(['casual', 'sharp'] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          className={aiDifficulty === d ? 'is-active' : ''}
                          onClick={() => setAiDifficulty(d)}
                        >
                          {d === 'casual' ? 'Casual' : 'Sharp'}
                        </button>
                      ))}
                    </div>
                  </label>
                )}

                <label className="cas-field is-wide">
                  <span>Wildlife Scoring Set</span>
                  <div className="cas-seg is-wrap">
                    {(
                      [
                        ['starterA', 'Starter (A)'],
                        ['randomABCD', 'Random (A–D)'],
                        ['family', 'Family'],
                        ['intermediate', 'Intermediate ★'],
                        ['custom', 'Custom'],
                      ] as const
                    ).map(([sm, lbl]) => (
                      <button
                        key={sm}
                        type="button"
                        className={scoringMode === sm ? 'is-active' : ''}
                        onClick={() => setScoringMode(sm)}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </label>

                {scoringMode === 'custom' && (
                  <div className="cas-custom-scoring">
                    {ALL_ANIMALS.map((a) => (
                      <label key={a} className="cas-custom-row">
                        <span>{ANIMAL_META[a].label}</span>
                        <select
                          value={customCards[a]}
                          onChange={(e) =>
                            setCustomCards((prev) => ({ ...prev, [a]: e.target.value as ScoringVariant }))
                          }
                        >
                          {(['A', 'B', 'C', 'D', 'intermediate'] as const).map((v) => (
                            <option key={v} value={v}>
                              {v === 'intermediate' ? 'Intermediate ★' : `Card ${v} — ${getScoringCard(a, v).title}`}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <SeedInputRow value={seedInput} onChange={setSeedInput} />

              <div className="cas-setup-actions">
                <button type="button" className="cas-btn is-muted" onClick={onBackHome}>
                  Back to Hub
                </button>
                <button type="button" className="cas-btn is-primary" onClick={handleStartLocal}>
                  Start Cascadia
                </button>
              </div>
            </>
          ) : (
            <div className="cas-lan-box">
              {!lan.roomId ? (
                <>
                  <label className="cas-field">
                    <span>Your Display Name</span>
                    <input
                      type="text"
                      value={lanPlayerName}
                      onChange={(e) => setLanPlayerName(e.target.value)}
                      placeholder="Your name"
                    />
                  </label>
                  <div className="cas-setup-actions">
                    <button type="button" className="cas-btn is-muted" onClick={onBackHome}>
                      Back to Hub
                    </button>
                    <button type="button" className="cas-btn is-primary" onClick={() => void lan.createLobby(generateNumericRoomCode('CAS-', 1000, 9000), lanPlayerName)}>
                      Create LAN Room
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="cas-lan-code">Room Code: <strong>{lan.roomId}</strong></p>
                  <div className="cas-lan-seats">
                    {lan.lobby?.members.map((m, idx) => (
                      <div key={m.clientId} className="cas-lan-seat">
                        <span>{m.name || `Player ${idx + 1}`}</span>
                        <span className="cas-chip is-muted">{m.ready ? 'Ready' : 'Joined'}</span>
                      </div>
                    ))}
                  </div>
                  <div className="cas-setup-actions">
                    <button type="button" className="cas-btn is-muted" onClick={() => void lan.leaveRoom()}>
                      Leave Room
                    </button>
                    {isHost && (
                      <button type="button" className="cas-btn is-primary" onClick={() => void handleStartLan()}>
                        Start Match
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Shared Menu ──────────────────────────────────────────────────────────
  const gameMenu = (
    <GameMenu
      theme="forest"
      seed={state.seed}
      lan={
        isLan
          ? { roomId: lan.roomId, connected: lan.connected, clientsCount: lan.clientsCount }
          : null
      }
      actions={[
        {
          id: 'cutscenes',
          label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`,
          icon: <Sparkles size={15} />,
          keepOpen: true,
          onClick: toggleCutscenes,
        },
        {
          id: 'rules',
          label: 'Rules & Scorepad (G)',
          icon: <BookOpen size={15} />,
          onClick: () => setInspectTarget({ kind: 'guide' }),
        },
        {
          id: 'hotkeys',
          label: 'Hotkeys (?)',
          icon: <Keyboard size={15} />,
          onClick: () => setHotkeysOpen(true),
        },
      ]}
      onNewGame={isLan ? undefined : () => setGameState(null)}
      onBackHome={onBackHome}
    />
  );

  const viewedPlayer = viewingPlayerIdx !== null ? state.players[viewingPlayerIdx] : me!;
  const over = getMarketOverpopulation(state.market);
  const draftedDef = state.draftedTileDefId !== null ? HABITAT_TILES[state.draftedTileDefId] : null;
  const legalTokenCoords =
    state.turnStep === 'place-token' && state.draftedToken
      ? getLegalTokenCoords(me!.board, state.draftedToken)
      : [];

  return (
    <div
      className="cas-shell"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(6,16,20,0.45), rgba(6,16,20,0.68)), url(${CASCADIA_ASSETS.tabletop})`,
      }}
    >
      {isPhone ? (
        <CascadiaPhone
          state={state}
          me={me!}
          isMyTurn={isMyTurn}
          menu={gameMenu}
          pendingSpot={pendingSpot}
          pendingRotation={pendingRotation}
          selectedTileSlot={selectedTileSlot}
          selectedTokenSlot={selectedTokenSlot}
          onSelectTileSlot={setSelectedTileSlot}
          onSelectTokenSlot={setSelectedTokenSlot}
          onSelectSpot={(q, r) => {
            setPendingSpot({ q, r });
            setPendingRotation(0);
          }}
          onRotate={(delta) => setPendingRotation((r) => (r + delta + 6) % 6)}
          onDispatch={dispatchAction}
          onInspectScoring={(animal) => setInspectTarget({ kind: 'scoring-card', animal })}
          onInspectTile={(tile) => setInspectTarget({ kind: 'tile', tile })}
          onOpenLog={() => setLogOpen(true)}
        />
      ) : (
        /* ── Desktop 3-Tier Tabletop Layout ── */
        <div className="cas-desktop">
          {/* Tier 1: Slim Sticky Flow Bar */}
          <header className="cas-topbar">
            <div className="cas-brand">
              <strong>Cascadia</strong>
              <span className="cas-chip">
                Turn {state.round}/{state.totalRounds}
              </span>
              <span className="cas-chip is-muted">{state.tileBag.length} tiles left</span>
              <span className="cas-chip is-muted">{describeScoringConfig(state.scoringConfig)}</span>
            </div>

            <div className="cas-players-strip">
              {state.players.map((p, idx) => {
                const isAct = state.activePlayerIndex === idx && state.phase === 'playing';
                const est = ALL_ANIMALS.reduce(
                  (s, a) => s + scoreAnimal(p.board, a, state.scoringConfig.cards[a]),
                  0
                );
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`cas-player-pill ${isAct ? 'is-turn' : ''} ${viewingPlayerIdx === idx ? 'is-viewing' : ''}`}
                    onClick={() => setViewingPlayerIdx(p.id === me!.id ? null : idx)}
                  >
                    <i className="cas-swatch" style={{ background: p.color }} />
                    <span>{p.name}</span>
                    <span className="cas-mini-nat">
                      <img src={CASCADIA_ASSETS.tokens.nature} alt="" />
                      {p.natureTokens}
                    </span>
                    <strong>{est}</strong>
                  </button>
                );
              })}
            </div>

            <div className="cas-topbar-actions">
              <button
                type="button"
                className="cas-icon-btn"
                onClick={() => setLogOpen((v) => !v)}
                aria-label="Toggle Chronicle log"
                title="Chronicle Log (L)"
              >
                <ScrollText size={16} />
                <span className="cas-badge">{state.log.length}</span>
              </button>
              {gameMenu}
            </div>
          </header>

          {/* Tier 2: Contextual Prompt / Action Ribbon */}
          <div className="cas-ribbon">
            <div className="cas-ribbon-text">
              {state.phase === 'finished' ? (
                <>
                  <Trophy size={16} /> Game Over! Click <strong>View Scores</strong> or inspect any map.
                </>
              ) : !isMyTurn ? (
                <>
                  <span className="cas-ai-tag">{activePlayer?.isAi ? 'AI TURN' : 'WAITING'}</span>
                  <span>
                    {activePlayer?.name} is {state.turnStep === 'draft' ? 'choosing a pair' : state.turnStep === 'place-tile' ? 'placing a habitat tile' : 'placing a wildlife token'}...
                  </span>
                </>
              ) : state.turnStep === 'draft' ? (
                <span>
                  <strong>Your turn:</strong>{' '}
                  {state.natureDecoupleActive
                    ? 'Pick any habitat tile AND any wildlife token, then confirm.'
                    : 'Draft 1 habitat tile + paired wildlife token from the market.'}
                </span>
              ) : state.turnStep === 'place-tile' ? (
                <span>
                  <strong>Place tile #{draftedDef?.id}:</strong>{' '}
                  {pendingSpot ? 'Rotate with Q/E or buttons, then confirm.' : 'Click a glowing hex adjacent to your map.'}
                </span>
              ) : (
                <span>
                  <strong>Place {ANIMAL_META[state.draftedToken!].label}:</strong>{' '}
                  {legalTokenCoords.length > 0
                    ? `Click a glowing empty ${ANIMAL_META[state.draftedToken!].label} tile (${legalTokenCoords.length} legal).`
                    : 'No matching empty tile — return the token to the bag.'}
                </span>
              )}
              {errorMsg && <span className="cas-err">{errorMsg}</span>}
            </div>

            <div className="cas-ribbon-ctas">
              {state.phase === 'finished' && (
                <button
                  type="button"
                  className="cas-btn-xs is-primary"
                  onClick={() => setCutsceneDismissedId(0)}
                >
                  <Trophy size={14} /> Final Scores
                </button>
              )}
              {viewingPlayerIdx !== null && (
                <button type="button" className="cas-btn-xs" onClick={() => setViewingPlayerIdx(null)}>
                  <Eye size={14} /> Back to My Map
                </button>
              )}
              {isMyTurn && state.turnStep === 'draft' && over?.count === 3 && !state.usedOptionalWipeThisTurn && (
                <button
                  type="button"
                  className="cas-btn-xs is-warn"
                  onClick={() => dispatchAction({ type: 'wipe-overpopulation' })}
                >
                  Clear 3 {ANIMAL_META[over.animal].label}
                </button>
              )}
              {isMyTurn && state.turnStep === 'draft' && (me!.natureTokens > 0 || state.natureDecoupleActive) && (
                <>
                  {state.natureDecoupleActive ? (
                    <>
                      <button
                        type="button"
                        className="cas-btn-xs is-primary"
                        disabled={selectedTileSlot === null || selectedTokenSlot === null}
                        onClick={() =>
                          selectedTileSlot !== null &&
                          selectedTokenSlot !== null &&
                          dispatchAction({ type: 'draft-pair', tileSlot: selectedTileSlot, tokenSlot: selectedTokenSlot })
                        }
                      >
                        Confirm Draft
                      </button>
                      <button
                        type="button"
                        className="cas-btn-xs"
                        onClick={() => dispatchAction({ type: 'cancel-nature-decouple' })}
                      >
                        Cancel Decouple
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="cas-btn-xs"
                        onClick={() => dispatchAction({ type: 'use-nature-decouple' })}
                      >
                        Decouple Pair (1)
                      </button>
                      <button
                        type="button"
                        className="cas-btn-xs"
                        onClick={() => { setWipeOpen((v) => !v); setWipeSlots([]); }}
                      >
                        {wipeOpen ? 'Cancel Wipe' : 'Replace Tokens (1)'}
                      </button>
                    </>
                  )}
                </>
              )}
              {isMyTurn && wipeOpen && (
                <button
                  type="button"
                  className="cas-btn-xs is-primary"
                  disabled={wipeSlots.length === 0}
                  onClick={() => {
                    dispatchAction({ type: 'use-nature-wipe', slots: wipeSlots });
                    setWipeOpen(false);
                    setWipeSlots([]);
                  }}
                >
                  Replace {wipeSlots.length}
                </button>
              )}
              {isMyTurn && state.turnStep === 'place-tile' && draftedDef && (
                <>
                  <button
                    type="button"
                    className="cas-btn-xs"
                    onClick={() => setPendingRotation((r) => (r + 5) % 6)}
                    aria-label="Rotate left"
                  >
                    <RotateCcw size={14} /> Q
                  </button>
                  <button
                    type="button"
                    className="cas-btn-xs"
                    onClick={() => setPendingRotation((r) => (r + 1) % 6)}
                    aria-label="Rotate right"
                  >
                    <RotateCw size={14} /> E
                  </button>
                  <button
                    type="button"
                    className="cas-btn-xs is-primary"
                    disabled={!pendingSpot}
                    onClick={() =>
                      pendingSpot &&
                      dispatchAction({ type: 'place-tile', q: pendingSpot.q, r: pendingSpot.r, rotation: pendingRotation })
                    }
                  >
                    <Check size={14} /> Confirm Tile
                  </button>
                </>
              )}
              {isMyTurn && state.turnStep === 'place-token' && (
                <button
                  type="button"
                  className="cas-btn-xs is-muted"
                  onClick={() => dispatchAction({ type: 'discard-token' })}
                >
                  <X size={14} /> Return Token
                </button>
              )}
            </div>
          </div>

          {/* Tier 3: Main Workspace — Market + Scoring on Left, Hex Map on Right */}
          <div className="cas-workspace">
            <aside className="cas-rail">
              {/* 4-Slot Draft Market */}
              <section className={`cas-panel ${setupAnim.waveClass('market')}`}>
                <div className="cas-panel-head">
                  <h3>Draft Market</h3>
                  {over && (
                    <span className={`cas-over-pill ${over.count >= 4 ? 'is-crit' : ''}`}>
                      {over.count}× {ANIMAL_META[over.animal].label}
                    </span>
                  )}
                </div>
                <div className="cas-market-rows">
                  {state.market.map((slot, i) => {
                    const def = slot.tileDefId !== null ? HABITAT_TILES[slot.tileDefId] : null;
                    const tok = slot.token;
                    const isTileSel = state.natureDecoupleActive && selectedTileSlot === i;
                    const isTokSel = state.natureDecoupleActive && selectedTokenSlot === i;
                    const isWipeSel = wipeOpen && wipeSlots.includes(i);
                    return (
                      <div key={i} className={`cas-market-row ${isWipeSel ? 'is-wipe' : ''}`}>
                        <span className="cas-slot-num">{i + 1}</span>
                        <div className="cas-market-tile-cell">
                          {def ? (
                            <button
                              type="button"
                              className={`cas-market-btn ${isTileSel ? 'is-selected' : ''}`}
                              disabled={!isMyTurn || state.turnStep !== 'draft' || wipeOpen}
                              onClick={() =>
                                state.natureDecoupleActive
                                  ? setSelectedTileSlot(i)
                                  : dispatchAction({ type: 'draft-pair', tileSlot: i, tokenSlot: i })
                              }
                              title={`Tile #${def.id}${def.keystone ? ' (Keystone)' : ''}`}
                            >
                              <img src={def.image} alt={`Tile #${def.id}`} />
                            </button>
                          ) : (
                            <span className="cas-empty-slot">—</span>
                          )}
                        </div>
                        <div className="cas-market-tok-cell">
                          {tok ? (
                            <button
                              type="button"
                              className={`cas-market-btn is-tok ${isTokSel ? 'is-selected' : ''}`}
                              disabled={!isMyTurn || state.turnStep !== 'draft'}
                              onClick={() => {
                                if (wipeOpen) {
                                  setWipeSlots((prev) =>
                                    prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]
                                  );
                                } else if (state.natureDecoupleActive) {
                                  setSelectedTokenSlot(i);
                                } else {
                                  dispatchAction({ type: 'draft-pair', tileSlot: i, tokenSlot: i });
                                }
                              }}
                              title={ANIMAL_META[tok].label}
                            >
                              <img src={CASCADIA_ASSETS.tokens[tok]} alt={tok} />
                            </button>
                          ) : (
                            <span className="cas-empty-slot">—</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Active Scoring Goals (Real Cards) */}
              <section className={`cas-panel ${setupAnim.waveClass('cards')}`}>
                <div className="cas-panel-head">
                  <h3>Scoring Cards</h3>
                  <span className="cas-panel-hint">Click to inspect</span>
                </div>
                <div className="cas-scoring-strip">
                  {ALL_ANIMALS.map((a) => {
                    const card = getScoringCard(a, state.scoringConfig.cards[a]);
                    const pts = scoreAnimal(viewedPlayer.board, a, state.scoringConfig.cards[a]);
                    return (
                      <div key={a} className="cas-sc-thumb">
                        <button
                          type="button"
                          className="cas-sc-btn"
                          onClick={() => setInspectTarget({ kind: 'scoring-card', animal: a })}
                          title={`${ANIMAL_META[a].label}: ${card.title}`}
                        >
                          <img src={card.image} alt={`${card.title} scoring card`} />
                        </button>
                        <span className="cas-sc-pts">{pts}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="cas-corridor-row">
                  {ALL_HABITATS.map((h) => (
                    <span
                      key={h}
                      className="cas-cor-chip"
                      style={{ background: HABITAT_META[h].bg }}
                      title={`Largest ${HABITAT_META[h].label} corridor`}
                    >
                      {HABITAT_META[h].short} {largestHabitatCorridor(viewedPlayer.board, h)}
                    </span>
                  ))}
                </div>
              </section>
            </aside>

            {/* Primary Interactive Hex Map */}
            <main className={`cas-stage ${setupAnim.waveClass('board')}`}>
              <div className="cas-stage-label">
                <i className="cas-swatch" style={{ background: viewedPlayer.color }} />
                <span>
                  {viewedPlayer.name}&apos;s Habitat ({Object.keys(viewedPlayer.board).length} tiles)
                </span>
              </div>
              <CascadiaBoard
                player={viewedPlayer}
                interactive={isMyTurn && viewingPlayerIdx === null}
                turnStep={state.turnStep}
                draftedTileDefId={state.draftedTileDefId}
                draftedToken={state.draftedToken}
                pendingSpot={pendingSpot}
                pendingRotation={pendingRotation}
                onSelectSpot={(q, r) => {
                  setPendingSpot({ q, r });
                  if (!pendingSpot) setPendingRotation(0);
                }}
                onPlaceToken={(q, r) => dispatchAction({ type: 'place-token', q, r })}
                onInspectTile={(tile) => setInspectTarget({ kind: 'tile', tile })}
              />
            </main>
          </div>
        </div>
      )}

      {/* Setup Choreography Toast */}
      <SetupStageToast setup={setupAnim} />

      {/* Non-blocking AI toast */}
      {aiToast && !logOpen && (
        <div className="cas-ai-toast" role="status" aria-live="polite">
          {aiToast}
        </div>
      )}

      {/* Chronicle Slide-Over Drawer */}
      {logOpen && (
        <div className="cas-drawer-backdrop" onClick={() => setLogOpen(false)}>
          <div
            className="cas-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Cascadia Chronicle Log"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cas-modal-head">
              <h2>Chronicle</h2>
              <button
                type="button"
                className="cas-icon-btn"
                onClick={() => setLogOpen(false)}
                aria-label="Close Chronicle log"
              >
                <X size={18} />
              </button>
            </div>
            <ul className="cas-log-list">
              {[...state.log].reverse().map((e) => (
                <li key={e.id}>
                  <span className="cas-log-turn">T{e.turn}</span>
                  <strong>{e.playerName}</strong> {e.text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Inspector / Rules Modal */}
      <CascadiaHelpCard
        target={inspectTarget}
        state={state}
        activePlayer={viewedPlayer}
        onClose={() => setInspectTarget(null)}
      />

      {/* Hotkeys Guide */}
      {hotkeysOpen && (
        <HotkeysGuideModal
          title="Cascadia Hotkeys"
          shortcuts={CASCADIA_HOTKEYS}
          onClose={() => setHotkeysOpen(false)}
        />
      )}

      {/* Cutscene Modal (Keystone / Overpopulation / Final Scores) with mandatory bottom Peek Board */}
      {activeCutscene && (
        <CombatCutsceneModal
          stay={activeCutscene.kind === 'game-over'}
          kicker={activeCutscene.kind === 'game-over' ? 'FINAL SCORING' : activeCutscene.kind === 'keystone' ? 'KEYSTONE BONUS' : 'MARKET EVENT'}
          title={activeCutscene.title}
          subtitle={activeCutscene.summary}
          accentColor="#22c55e"
          peekBoard={peeking}
          onTogglePeek={() => setPeeking((v) => !v)}
          onClose={() => {
            setPeeking(false);
            setCutsceneDismissedId(activeCutscene.id);
          }}
          onDisableCutscenes={() => {
            setCutscenesEnabled(false);
            setPeeking(false);
            setCutsceneDismissedId(activeCutscene.id);
          }}
        >
          {activeCutscene.kind === 'game-over' && state.scores ? (
            <div className="cas-final-table-wrap">
              <table className="cas-final-table">
                <thead>
                  <tr>
                    <th>Player</th>
                    {ALL_ANIMALS.map((a) => (
                      <th key={a}>{ANIMAL_META[a].label}</th>
                    ))}
                    <th>Corridors</th>
                    <th>Bonus</th>
                    <th>Nature</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {[...state.scores]
                    .sort((a, b) => b.total - a.total || b.natureTokens - a.natureTokens)
                    .map((s) => (
                      <tr key={s.playerId} className={state.winners.includes(s.playerId) ? 'is-winner' : ''}>
                        <td>{s.name}</td>
                        {ALL_ANIMALS.map((a) => (
                          <td key={a}>{s.animals[a]}</td>
                        ))}
                        <td>{s.habitatBaseTotal}</td>
                        <td>+{s.habitatBonusTotal}</td>
                        <td>+{s.natureTokens}</td>
                        <td><strong>{s.total}</strong></td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="cas-event-art">
              {activeCutscene.animal && (
                <img src={CASCADIA_ASSETS.tokens[activeCutscene.animal]} alt={activeCutscene.animal} />
              )}
              {activeCutscene.kind === 'keystone' && (
                <img src={CASCADIA_ASSETS.tokens.nature} alt="Nature Token" />
              )}
            </div>
          )}
        </CombatCutsceneModal>
      )}
    </div>
  );
};
