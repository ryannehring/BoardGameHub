import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Eye, Keyboard, ScrollText, Sparkles, Sprout, Trophy, X } from 'lucide-react';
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
import { FS_ASSETS, FS_SEAT_COLORS, TREE_SYMBOL_COLOR } from './assets';
import { chooseForestAiAction } from './ai';
import { FOREST_CARD_MAP } from './data';
import {
  HAND_LIMIT,
  applyForestAction,
  cardMatchesSymbol,
  createForestShuffleGame,
  getHalfDef,
  scoreForestShuffle,
} from './engine';
import { ForestShuffleBoard } from './ForestShuffleBoard';
import { ForestShuffleHelpCard, type ForestInspectTarget } from './ForestShuffleHelpCard';
import { ForestShufflePhone } from './ForestShufflePhone';
import type { CardSlot, ForestAction, ForestSeatConfig, ForestShuffleState } from './types';
import './forestShuffle.css';

const FS_HOTKEYS: HotkeySpec[] = [
  { keys: ['D'], label: 'Draw 1 card from the Forest deck' },
  { keys: ['1', '9'], label: 'Select card 1–9 in hand' },
  { keys: ['G'], label: 'Open Rules & Expansion Guide' },
  { keys: ['L'], label: 'Toggle Chronicle log drawer' },
  { keys: ['P'], label: 'Peek Board during cutscene' },
  { keys: ['Esc'], label: 'Cancel selection or close dialog' },
  { keys: ['?'], label: 'Show hotkeys guide' },
];

const FS_SETUP_WAVES = [
  { id: 'clearing', label: 'Preparing the Forest Clearing...', delayMs: 0 },
  { id: 'hand', label: 'Dealing opening hands...', delayMs: 320 },
];

export const ForestShuffleApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const isPhone = useIsPhone();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('forest-shuffle');

  // Setup state
  const [mode, setMode] = useState<'ai' | 'local' | 'lan'>('ai');
  const [playerCount, setPlayerCount] = useState(2);
  const [aiDifficulty, setAiDifficulty] = useState<'casual' | 'sharp'>('sharp');
  const [alpine, setAlpine] = useState(true);
  const [woodland, setWoodland] = useState(true);
  const [collectorsCaves, setCollectorsCaves] = useState(true);
  const [seedInput, setSeedInput] = useState('');
  const [lanPlayerName, setLanPlayerName] = useState('Player');
  const [gameState, setGameState] = useState<ForestShuffleState | null>(null);

  const lan = useLanRoom<ForestShuffleState>({
    gameType: 'forest-shuffle',
    initialRoomCode,
    maxPlayers: 5,
    setLocalState: setGameState,
    onStateSync: (synced) => setGameState(synced),
  });
  useSeedForOneGame(gameState, lan.roomId, setSeedInput);
  const state = gameState;
  const isLan = Boolean(lan.roomId);
  const isHost = !isLan || lan.lobby?.hostClientId === lan.clientId;

  // Interactive UI selections
  const [selectedHandIdx, setSelectedHandIdx] = useState<number | null>(null);
  const [selectedSide, setSelectedSide] = useState<CardSlot | null>(null);
  const [paymentIndices, setPaymentIndices] = useState<number[]>([]);
  const [viewingIdx, setViewingIdx] = useState<number | null>(null);

  // Overlays
  const [inspectTarget, setInspectTarget] = useState<ForestInspectTarget | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [dismissedEventId, setDismissedEventId] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const [aiToast, setAiToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const prevLogLen = useRef(0);

  const setupAnim = useSetupChoreography({
    matchKey: state ? `${state.seed}-${state.players.length}` : null,
    waves: FS_SETUP_WAVES,
    enabled: Boolean(state && state.turn === 1 && state.phase === 'playing'),
  });

  const mySeatIdx = useMemo(() => {
    if (!state) return 0;
    if (isLan && lan.controlledPlayerId) {
      const i = state.players.findIndex((p) => p.id === lan.controlledPlayerId);
      if (i >= 0) return i;
    }
    if (mode === 'local') return state.activePlayerIndex;
    const h = state.players.findIndex((p) => !p.isAi);
    return h >= 0 ? h : 0;
  }, [state, isLan, lan.controlledPlayerId, mode]);

  const activePlayer = state ? state.players[state.activePlayerIndex] : null;
  const me = state ? state.players[mySeatIdx] : null;
  const isMyTurn = Boolean(state && activePlayer && state.phase === 'playing' && state.activePlayerIndex === mySeatIdx && !activePlayer.isAi);

  useEffect(() => {
    setSelectedHandIdx(null);
    setSelectedSide(null);
    setPaymentIndices([]);
    setErrorMsg(null);
  }, [state?.activePlayerIndex, state?.turn, state?.pending.length]);

  // During Mole the turn (and pending head) survive each paid play, so clear
  // the selection whenever the hand changes size instead of pointing at a
  // card that has already been played or spent as payment.
  const myHandLength = state && me ? me.hand.length : 0;
  useEffect(() => {
    if (state?.pending[0]?.kind !== 'mole-play') return;
    setSelectedHandIdx(null);
    setSelectedSide(null);
    setPaymentIndices([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myHandLength]);

  useEffect(() => {
    if (!state) return;
    if (state.log.length > prevLogLen.current) {
      const latest = state.log[state.log.length - 1];
      const actor = state.players.find((p) => p.id === latest.playerId);
      if (actor?.isAi && latest.playerId !== 'system') {
        const txt = `${latest.playerName} ${latest.text}`;
        setAiToast(txt);
        const t = window.setTimeout(() => setAiToast((c) => (c === txt ? null : c)), 3200);
        prevLogLen.current = state.log.length;
        return () => window.clearTimeout(t);
      }
    }
    prevLogLen.current = state.log.length;
  }, [state?.log.length, state]);

  const dispatchAction = useCallback(
    (action: ForestAction) => {
      setErrorMsg(null);
      try {
        if (isLan) {
          lan.mutateShared((cur) => applyForestAction(cur, action));
        } else {
          setGameState((cur) => (cur ? applyForestAction(cur, action) : cur));
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Illegal move.');
      }
    },
    [isLan, lan]
  );

  useEffect(() => {
    if (!state || state.phase !== 'playing' || !isHost || setupAnim.isAnimating) return;
    const cur = state.players[state.activePlayerIndex];
    if (!cur?.isAi) return;
    const t = window.setTimeout(() => {
      dispatchAction(chooseForestAiAction(state));
    }, 520);
    return () => window.clearTimeout(t);
  }, [state, isHost, setupAnim.isAnimating, dispatchAction]);

  const activeCutscene = useMemo(() => {
    if (!state?.lastEvent) return null;
    if (state.lastEvent.id <= dismissedEventId) return null;
    if (!cutscenesEnabled && state.lastEvent.kind !== 'game-over') return null;
    return state.lastEvent;
  }, [state?.lastEvent, dismissedEventId, cutscenesEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.key === 'Escape') {
        if (peeking) { setPeeking(false); return; }
        if (inspectTarget) { setInspectTarget(null); return; }
        if (hotkeysOpen) { setHotkeysOpen(false); return; }
        if (logOpen) { setLogOpen(false); return; }
        if (activeCutscene && activeCutscene.kind !== 'game-over') { setDismissedEventId(activeCutscene.id); return; }
        setSelectedHandIdx(null); setSelectedSide(null); setPaymentIndices([]);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '?') { setHotkeysOpen((v) => !v); return; }
      if (e.key.toLowerCase() === 'p' && activeCutscene) { setPeeking((v) => !v); return; }
      if (!state) return;
      if (e.key.toLowerCase() === 'g') { setInspectTarget((c) => (c?.kind === 'guide' ? null : { kind: 'guide' })); return; }
      if (e.key.toLowerCase() === 'l') { setLogOpen((v) => !v); return; }
      if (!isMyTurn) return;
      if (e.key.toLowerCase() === 'd' && state.pending.length === 0 && state.drawsThisTurn < 2 && me && me.hand.length < HAND_LIMIT) {
        dispatchAction({ type: 'draw-deck' });
      }
      if (/^[1-9]$/.test(e.key) && me) {
        const i = Number(e.key) - 1;
        if (i < me.hand.length) {
          if (selectedHandIdx !== null && selectedHandIdx !== i) {
            setPaymentIndices((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));
          } else {
            setSelectedHandIdx(selectedHandIdx === i ? null : i);
            setSelectedSide(null);
            setPaymentIndices([]);
          }
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [state, isMyTurn, peeking, inspectTarget, hotkeysOpen, logOpen, activeCutscene, me, selectedHandIdx, dispatchAction]);

  const handleStartLocal = () => {
    const seed = resolveGameSeed(seedInput);
    const aiNames = ['Birch', 'Rowan', 'Fern', 'Cedar'];
    const seats: ForestSeatConfig[] = Array.from({ length: playerCount }, (_, idx) => ({
      id: `p${idx}`,
      name: mode === 'local' ? `Player ${idx + 1}` : idx === 0 ? 'You' : aiNames[(idx - 1) % aiNames.length],
      color: FS_SEAT_COLORS[idx],
      isAi: mode === 'ai' && idx > 0,
      aiDifficulty,
    }));
    setGameState(createForestShuffleGame(seats, seed, { alpine, woodland, collectorsCaves }));
    setDismissedEventId(0);
    setViewingIdx(null);
    setLogOpen(false);
    setPeeking(false);
  };

  const handleStartLan = async () => {
    const seed = resolveGameSeed(seedInput);
    const members = lan.lobby?.members ?? [];
    if (members.length < 2) return;
    const seats: ForestSeatConfig[] = members.map((m, idx) => ({
      id: `p${idx}`,
      name: m.name || `Player ${idx + 1}`,
      color: FS_SEAT_COLORS[idx % FS_SEAT_COLORS.length],
      isAi: false,
      aiDifficulty,
    }));
    const owners: Record<string, string> = {};
    members.forEach((m, idx) => { owners[`p${idx}`] = m.clientId; });
    await lan.startGame(createForestShuffleGame(seats, seed, { alpine, woodland, collectorsCaves }), owners);
  };

  const togglePayment = (i: number) => {
    setPaymentIndices((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));
  };

  // ── Setup ──
  if (!state) {
    return (
      <div
        className="fs-setup-root"
        style={{ backgroundImage: `linear-gradient(180deg, rgba(6,16,10,0.7), rgba(6,14,10,0.92)), url(${FS_ASSETS.tabletop})` }}
      >
        <div className="fs-setup-card">
          <div className="fs-setup-hero">
            <img src={FS_ASSETS.cover} alt="Forest Shuffle" />
            <div>
              <span className="fs-eyebrow">Official Steam Workshop Edition</span>
              <h1>Forest Shuffle</h1>
              <p>Plant trees and tuck split wildlife cards to build a thriving ecosystem — featuring the Base Game plus Alpine, Woodland Edge, and Collector&apos;s Caves!</p>
            </div>
          </div>

          <div className="fs-mode-tabs" role="tablist">
            {([['ai', 'vs AI'], ['local', 'Hot-Seat'], ['lan', 'LAN Room']] as const).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                className={`fs-mode-btn ${mode === m ? 'is-active' : ''}`}
                onClick={() => setMode(m)}
              >
                {lbl}
              </button>
            ))}
          </div>

          {mode !== 'lan' ? (
            <>
              <div className="fs-setup-grid">
                <label className="fs-field">
                  <span>Players</span>
                  <div className="fs-seg">
                    {[2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" className={playerCount === n ? 'is-active' : ''} onClick={() => setPlayerCount(n)}>
                        {n}P
                      </button>
                    ))}
                  </div>
                </label>

                {mode === 'ai' && (
                  <label className="fs-field">
                    <span>AI Difficulty</span>
                    <div className="fs-seg">
                      {(['casual', 'sharp'] as const).map((d) => (
                        <button key={d} type="button" className={aiDifficulty === d ? 'is-active' : ''} onClick={() => setAiDifficulty(d)}>
                          {d === 'casual' ? 'Casual' : 'Sharp'}
                        </button>
                      ))}
                    </div>
                  </label>
                )}

                <div className="fs-field is-wide">
                  <span>Expansions (from Workshop mod)</span>
                  <div className="fs-seg is-wrap">
                    <button type="button" className={alpine ? 'is-active' : ''} onClick={() => setAlpine((v) => !v)}>
                      Alpine (+36) {alpine ? '✓' : ''}
                    </button>
                    <button type="button" className={woodland ? 'is-active' : ''} onClick={() => setWoodland((v) => !v)}>
                      Woodland Edge (+36) {woodland ? '✓' : ''}
                    </button>
                    <button type="button" className={collectorsCaves ? 'is-active' : ''} onClick={() => setCollectorsCaves((v) => !v)}>
                      Collector&apos;s Caves {collectorsCaves ? '✓' : ''}
                    </button>
                  </div>
                </div>
              </div>

              <SeedInputRow value={seedInput} onChange={setSeedInput} />

              <div className="fs-setup-actions">
                <button type="button" className="fs-btn" onClick={onBackHome}>Back to Hub</button>
                <button type="button" className="fs-btn is-primary" onClick={handleStartLocal}>Start Forest Shuffle</button>
              </div>
            </>
          ) : (
            <div className="fs-lan-box">
              {!lan.roomId ? (
                <>
                  <label className="fs-field">
                    <span>Display Name</span>
                    <input type="text" value={lanPlayerName} onChange={(e) => setLanPlayerName(e.target.value)} />
                  </label>
                  <div className="fs-setup-actions">
                    <button type="button" className="fs-btn" onClick={onBackHome}>Back to Hub</button>
                    <button type="button" className="fs-btn is-primary" onClick={() => void lan.createLobby(generateNumericRoomCode('FS-', 1000, 9000), lanPlayerName)}>
                      Create LAN Room
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>Room: <strong>{lan.roomId}</strong> ({lan.lobby?.members.length ?? 0} joined)</p>
                  <div className="fs-setup-actions">
                    <button type="button" className="fs-btn" onClick={() => void lan.leaveRoom()}>Leave Room</button>
                    {isHost && (
                      <button type="button" className="fs-btn is-primary" disabled={(lan.lobby?.members.length ?? 0) < 2} onClick={() => void handleStartLan()}>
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

  const gameMenu = (
    <GameMenu
      theme="forest"
      seed={state.seed}
      lan={isLan ? { roomId: lan.roomId, connected: lan.connected, clientsCount: lan.clientsCount } : null}
      actions={[
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rules', label: 'Rules & Guide (G)', icon: <BookOpen size={15} />, onClick: () => setInspectTarget({ kind: 'guide' }) },
        { id: 'hotkeys', label: 'Hotkeys (?)', icon: <Keyboard size={15} />, onClick: () => setHotkeysOpen(true) },
      ]}
      onNewGame={isLan ? undefined : () => setGameState(null)}
      onBackHome={onBackHome}
    />
  );

  const viewed = viewingIdx !== null ? state.players[viewingIdx] : me!;
  const scores = scoreForestShuffle(state);
  const selDef = selectedHandIdx !== null ? FOREST_CARD_MAP[me!.hand[selectedHandIdx]] : null;
  const selHalf = selDef && selectedSide ? getHalfDef(selDef, selectedSide) : null;
  const requiredCost = selDef
    ? selDef.kind === 'tree' || selDef.kind === 'shrub'
      ? selDef.cost ?? 0
      : selHalf?.cost ?? 0
    : 0;
  const targetSym = selDef
    ? selDef.kind === 'tree' || selDef.kind === 'shrub'
      ? selDef.symbol!
      : selHalf?.symbol
    : undefined;
  const bonusReady =
    requiredCost > 0 &&
    paymentIndices.length === requiredCost &&
    targetSym !== undefined &&
    paymentIndices.every((pi) => cardMatchesSymbol(FOREST_CARD_MAP[me!.hand[pi]], targetSym));

  const pending = state.pending[0] ?? null;
  const canDraw = isMyTurn && !pending && state.drawsThisTurn < 2 && me!.hand.length < HAND_LIMIT;

  return (
    <div
      className="fs-shell"
      style={{ backgroundImage: `linear-gradient(180deg, rgba(6,16,10,0.48), rgba(6,14,10,0.72)), url(${FS_ASSETS.tabletop})` }}
    >
      {isPhone ? (
        <ForestShufflePhone
          state={state}
          me={me!}
          isMyTurn={isMyTurn}
          menu={gameMenu}
          selectedHandIdx={selectedHandIdx}
          selectedSide={selectedSide}
          paymentIndices={paymentIndices}
          onSelectHandIdx={setSelectedHandIdx}
          onSelectSide={setSelectedSide}
          onTogglePayment={togglePayment}
          onDispatch={dispatchAction}
          onInspectCard={(def) => setInspectTarget({ kind: 'card', def })}
          onOpenLog={() => setLogOpen(true)}
        />
      ) : (
        <div className="fs-desktop">
          {/* Top Flow Bar */}
          <header className="fs-topbar">
            <div className="fs-brand">
              <strong>Forest Shuffle</strong>
              <span className="fs-chip">❄ Winter {state.winterCount}/3</span>
              <span className="fs-chip is-muted">Deck {state.deck.length}</span>
              <span className="fs-chip is-muted">Clearing {state.clearing.length}/10</span>
            </div>

            <div className="fs-players-strip">
              {state.players.map((p, idx) => {
                const sc = scores.find((s) => s.playerId === p.id)?.total ?? 0;
                const isAct = state.activePlayerIndex === idx && state.phase === 'playing';
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`fs-player-pill ${isAct ? 'is-turn' : ''} ${viewingIdx === idx ? 'is-viewing' : ''}`}
                    onClick={() => setViewingIdx(p.id === me!.id ? null : idx)}
                  >
                    <i className="fs-swatch" style={{ background: p.color }} />
                    <span>{p.name}</span>
                    <span className="fs-sub-cnt">🌳{p.forest.length} ✋{p.hand.length}</span>
                    <strong>{sc}</strong>
                  </button>
                );
              })}
            </div>

            <div className="fs-top-actions">
              <button type="button" className="fs-icon-btn" onClick={() => setLogOpen((v) => !v)} aria-label="Toggle Chronicle log">
                <ScrollText size={16} />
                <span className="fs-badge">{state.log.length}</span>
              </button>
              {gameMenu}
            </div>
          </header>

          {/* Contextual Action Ribbon */}
          <div className="fs-ribbon">
            <div className="fs-ribbon-text">
              {state.phase === 'finished' ? (
                <span><Trophy size={15} /> Game Over! Final Forest Scoring complete.</span>
              ) : !isMyTurn ? (
                <span><strong className="fs-ai-tag">{activePlayer?.isAi ? 'AI TURN' : 'WAITING'}</strong> {activePlayer?.name} is taking a turn...</span>
              ) : pending ? (
                <span><strong>Effect:</strong> {pending.reason}</span>
              ) : state.drawsThisTurn > 0 ? (
                <span><strong>Draw step:</strong> Take 1 more card from the deck or Clearing (or end draw).</span>
              ) : selDef ? (
                <span>
                  <strong>
                    {selDef.kind === 'tree' || selDef.kind === 'shrub'
                      ? `Plant ${selDef.name}`
                      : selHalf
                      ? `Play ${selHalf.name} (${selectedSide})`
                      : 'Choose a half'}
                  </strong>
                  {' — '}Pay {requiredCost} card{requiredCost === 1 ? '' : 's'} ({paymentIndices.length}/{requiredCost})
                  {bonusReady && <span className="fs-bonus-pill">★ COLOR BONUS!</span>}
                </span>
              ) : (
                <span><strong>Your turn:</strong> Draw up to 2 cards (deck/Clearing), OR click a hand card to plant/play.</span>
              )}
              {errorMsg && <span className="fs-err">{errorMsg}</span>}
            </div>

            <div className="fs-ribbon-ctas">
              {state.phase === 'finished' && (
                <button type="button" className="fs-btn-xs is-primary" onClick={() => setDismissedEventId(0)}>
                  <Trophy size={14} /> Final Scores
                </button>
              )}
              {viewingIdx !== null && (
                <button type="button" className="fs-btn-xs" onClick={() => setViewingIdx(null)}>
                  <Eye size={14} /> My Forest
                </button>
              )}
              {isMyTurn && pending && (
                <button type="button" className="fs-btn-xs" onClick={() => dispatchAction({ type: 'skip-pending' })}>
                  Done / Skip
                </button>
              )}
              {isMyTurn && state.drawsThisTurn > 0 && (
                <button type="button" className="fs-btn-xs is-primary" onClick={() => dispatchAction({ type: 'end-draw-turn' })}>
                  End Draw Turn
                </button>
              )}
              {isMyTurn && selDef && (!pending || pending.kind === 'mole-play') && (
                <>
                  {selDef.kind !== 'tree' && selDef.kind !== 'shrub' && (
                    (selDef.kind === 'topBottom' ? (['top', 'bottom'] as const) : (['left', 'right'] as const)).map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`fs-btn-xs ${selectedSide === s ? 'is-active' : ''}`}
                        onClick={() => setSelectedSide(s)}
                      >
                        {s.toUpperCase()}: {getHalfDef(selDef, s)?.name} ({getHalfDef(selDef, s)?.cost})
                      </button>
                    ))
                  )}
                  {(selDef.kind === 'tree' || selDef.kind === 'shrub') && (
                    <button
                      type="button"
                      className="fs-btn-xs is-primary"
                      disabled={paymentIndices.length !== requiredCost}
                      onClick={() => dispatchAction({ type: 'play-tree', handIndex: selectedHandIdx!, paymentIndices })}
                    >
                      Confirm Plant
                    </button>
                  )}
                  {pending?.kind !== 'mole-play' && (
                  <button
                    type="button"
                    className="fs-btn-xs"
                    onClick={() => dispatchAction({ type: 'play-sapling', handIndex: selectedHandIdx! })}
                  >
                    <Sprout size={13} /> Sapling (0)
                  </button>
                  )}
                  <button
                    type="button"
                    className="fs-btn-xs"
                    onClick={() => { setSelectedHandIdx(null); setSelectedSide(null); setPaymentIndices([]); }}
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Main Workspace: Clearing + Forest + Docked Hand */}
          <div className="fs-workspace">
            <main className={`fs-stage ${setupAnim.waveClass('clearing')}`}>
              <ForestShuffleBoard
                player={viewed}
                deckCount={state.deck.length}
                clearing={state.clearing}
                winterCount={state.winterCount}
                winterImages={state.winterImages}
                interactive={isMyTurn && viewingIdx === null}
                placingDef={selDef && paymentIndices.length === requiredCost ? selDef : null}
                placingSide={selectedSide}
                canDraw={canDraw || Boolean(isMyTurn && pending?.kind.startsWith('take-clearing'))}
                onDrawDeck={() => dispatchAction({ type: 'draw-deck' })}
                onDrawClearing={(idx) => {
                  if (pending?.kind.startsWith('take-clearing')) {
                    dispatchAction({ type: 'resolve-take-clearing', clearingIndex: idx });
                  } else {
                    dispatchAction({ type: 'draw-clearing', index: idx });
                  }
                }}
                onChooseSlot={(treeUid, side) => {
                  if (pending?.kind === 'free-play' && selectedHandIdx !== null) {
                    dispatchAction({ type: 'resolve-free-play', handIndex: selectedHandIdx, targetTreeUid: treeUid, side });
                  } else if (selectedHandIdx !== null) {
                    dispatchAction({ type: 'play-dweller', handIndex: selectedHandIdx, side, targetTreeUid: treeUid, paymentIndices });
                  }
                }}
                onInspectCard={(def) => setInspectTarget({ kind: 'card', def })}
              />
            </main>

            {/* Rock-Steady Flat Hand Dock */}
            <footer className={`fs-hand-dock ${setupAnim.waveClass('hand')}`}>
              <div className="fs-hand-meta">
                <span>Your Hand ({me!.hand.length}/{HAND_LIMIT})</span>
                {selectedHandIdx !== null && requiredCost > 0 && (
                  <span className="fs-hand-hint">
                    Click {requiredCost - paymentIndices.length} more card{requiredCost - paymentIndices.length === 1 ? '' : 's'} to pay
                  </span>
                )}
              </div>
              <div className="fs-hand-row">
                {me!.hand.map((cid, idx) => {
                  const def = FOREST_CARD_MAP[cid];
                  if (!def) return null;
                  const isSel = selectedHandIdx === idx;
                  const isPay = paymentIndices.includes(idx);
                  const symMatch = targetSym ? cardMatchesSymbol(def, targetSym) : false;
                  return (
                    <div
                      key={`${cid}-${idx}`}
                      className={`fs-card-wrap fs-hand-card ${isSel ? 'is-sel' : ''} ${isPay ? 'is-pay' : ''} ${selectedHandIdx !== null && !isSel && symMatch ? 'is-match' : ''}`}
                    >
                      <button
                        type="button"
                        className="fs-card-btn"
                        disabled={!isMyTurn}
                        onClick={() => {
                          if (pending?.kind === 'tuck-hand-to-cave') {
                            dispatchAction({ type: 'resolve-tuck-cave', handIndex: idx });
                            return;
                          }
                          if (pending?.kind === 'play-saplings') {
                            dispatchAction({ type: 'resolve-play-sapling', handIndex: idx });
                            return;
                          }
                          if (pending?.kind === 'free-play') {
                            if (def.kind === 'tree' || def.kind === 'shrub') {
                              dispatchAction({ type: 'resolve-free-play', handIndex: idx });
                            } else {
                              setSelectedHandIdx(idx);
                              setSelectedSide(def.kind === 'topBottom' ? 'top' : 'left');
                            }
                            return;
                          }
                          if (selectedHandIdx !== null && selectedHandIdx !== idx) {
                            togglePayment(idx);
                          } else {
                            setSelectedHandIdx(isSel ? null : idx);
                            setSelectedSide(def.kind === 'topBottom' ? 'top' : def.kind === 'leftRight' ? 'left' : null);
                            setPaymentIndices([]);
                          }
                        }}
                      >
                        <img src={def.image} alt={def.name ?? def.code} />
                        {def.symbol && <span className="fs-dot-sym" style={{ background: TREE_SYMBOL_COLOR[def.symbol] }} />}
                        {isPay && <span className="fs-pay-badge">PAY</span>}
                        {!isPay && isSel && <span className="fs-sel-badge">PLAY</span>}
                      </button>
                      <button
                        type="button"
                        className="fs-info-btn"
                        aria-label={`Inspect ${def.name ?? def.code}`}
                        onClick={() => setInspectTarget({ kind: 'card', def })}
                      >
                        i
                      </button>
                    </div>
                  );
                })}
              </div>
            </footer>
          </div>
        </div>
      )}

      <SetupStageToast setup={setupAnim} />

      {aiToast && !logOpen && (
        <div className="fs-ai-toast" role="status" aria-live="polite">{aiToast}</div>
      )}

      {logOpen && (
        <div className="fs-drawer-backdrop" onClick={() => setLogOpen(false)}>
          <div className="fs-drawer" role="dialog" aria-modal="true" aria-label="Forest Shuffle Chronicle Log" onClick={(e) => e.stopPropagation()}>
            <div className="fs-modal-head">
              <h2>Chronicle</h2>
              <button type="button" className="fs-icon-btn" onClick={() => setLogOpen(false)} aria-label="Close Chronicle log">
                <X size={18} />
              </button>
            </div>
            <ul className="fs-log-list">
              {[...state.log].reverse().map((e) => (
                <li key={e.id}><span className="fs-log-t">T{e.turn}</span> <strong>{e.playerName}</strong> {e.text}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <ForestShuffleHelpCard target={inspectTarget} state={state} onClose={() => setInspectTarget(null)} />

      {hotkeysOpen && (
        <HotkeysGuideModal title="Forest Shuffle Hotkeys" shortcuts={FS_HOTKEYS} onClose={() => setHotkeysOpen(false)} />
      )}

      {activeCutscene && (
        <CombatCutsceneModal
          stay={activeCutscene.kind === 'game-over'}
          kicker={activeCutscene.kind === 'game-over' ? 'FINAL SCORING' : activeCutscene.kind === 'winter' ? 'WINTER CARD' : 'CLEARING'}
          title={activeCutscene.title}
          subtitle={activeCutscene.summary}
          accentColor="#38bdf8"
          peekBoard={peeking}
          onTogglePeek={() => setPeeking((v) => !v)}
          onDisableCutscenes={() => { setCutscenesEnabled(false); setPeeking(false); setDismissedEventId(activeCutscene.id); }}
          onClose={() => { setPeeking(false); setDismissedEventId(activeCutscene.id); }}
        >
          {activeCutscene.kind === 'game-over' && state.scores ? (
            <table className="fs-final-table">
              <thead>
                <tr><th>Player</th><th>Trees</th><th>Top</th><th>Bot</th><th>Left</th><th>Right</th><th>Cave</th><th>Total</th></tr>
              </thead>
              <tbody>
                {[...state.scores].sort((a, b) => b.total - a.total).map((s) => (
                  <tr key={s.playerId} className={state.winners.includes(s.playerId) ? 'is-winner' : ''}>
                    <td>{s.name}</td><td>{s.trees}</td><td>{s.top}</td><td>{s.bottom}</td><td>{s.left}</td><td>{s.right}</td><td>{s.cave}</td><td><strong>{s.total}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeCutscene.image ? (
            <div className="fs-event-card">
              <img src={activeCutscene.image} alt={activeCutscene.title} />
            </div>
          ) : null}
        </CombatCutsceneModal>
      )}
    </div>
  );
};
