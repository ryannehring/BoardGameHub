import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Keyboard, ScrollText, Sparkles, Sun, Trophy, X } from 'lucide-react';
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
import { EV_ASSETS, EV_CLANS, RESOURCE_LABEL, RESOURCE_LIST } from './assets';
import { chooseEverdellAiAction } from './ai';
import { BASIC_LOCATIONS, EVERDELL_CARD_MAP, FOREST_LOC_MAP } from './data';
import {
  CITY_LIMIT,
  HAND_LIMIT,
  applyEverdellAction,
  canAfford,
  canPlayCard,
  citySpacesUsed,
  createEverdellGame,
  findFreeOccupationCard,
  getLegalJudgeSwaps,
  getPlacedWorkerSpots,
  hasCardInCity,
  scoreEverdellGame,
} from './engine';
import { EverdellBoard } from './EverdellBoard';
import { EverdellHelpCard, type EverdellInspectTarget } from './EverdellHelpCard';
import { EverdellPhone } from './EverdellPhone';
import type { EverdellAction, EverdellSeatConfig, EverdellState, RangerSpotRef, Resource } from './types';
import './everdell.css';

const EV_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '8'], label: 'Play card 1–8 from your hand (if legal)' },
  { keys: ['S'], label: 'Prepare for Next Season (when all workers placed)' },
  { keys: ['G'], label: 'Open Rules & Construction↔Critter Pairings' },
  { keys: ['L'], label: 'Toggle Chronicle log drawer' },
  { keys: ['P'], label: 'Peek Board during cutscene' },
  { keys: ['Esc'], label: 'Close dialog / modal' },
  { keys: ['?'], label: 'Show hotkeys guide' },
];

const EV_SETUP_WAVES = [
  { id: 'board', label: 'Setting Everdell Valley...', delayMs: 0 },
  { id: 'hand', label: 'Dealing Meadow & opening hands...', delayMs: 320 },
];

export const EverdellApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const isPhone = useIsPhone();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('everdell');

  // Setup state
  const [mode, setMode] = useState<'ai' | 'local' | 'lan'>('ai');
  const [playerCount, setPlayerCount] = useState(2);
  const [aiDifficulty, setAiDifficulty] = useState<'casual' | 'sharp'>('sharp');
  const [myClanIdx, setMyClanIdx] = useState(0);
  const [seedInput, setSeedInput] = useState('');
  const [lanPlayerName, setLanPlayerName] = useState('Player');
  const [gameState, setGameState] = useState<EverdellState | null>(null);

  const lan = useLanRoom<EverdellState>({
    gameType: 'everdell',
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGameState,
    onStateSync: (synced) => setGameState(synced),
  });
  useSeedForOneGame(gameState, lan.roomId, setSeedInput);
  const state = gameState;
  const isLan = Boolean(lan.roomId);
  const isHost = !isLan || lan.lobby?.hostClientId === lan.clientId;

  // Overlays
  const [inspectTarget, setInspectTarget] = useState<EverdellInspectTarget | null>(null);
  const [viewingIdx, setViewingIdx] = useState<number | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [dismissedEventId, setDismissedEventId] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const [aiToast, setAiToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Explicit payment/target choice for a play-card click (Occupied / Crane /
  // Innkeeper / Fool) — never silently auto-spent.
  const [playChoice, setPlayChoice] = useState<{ source: 'hand' | 'meadow'; index: number } | null>(null);
  const [rangerFrom, setRangerFrom] = useState<RangerSpotRef | null>(null);
  const prevLogLen = useRef(0);

  const setupAnim = useSetupChoreography({
    matchKey: state ? `${state.seed}-${state.players.length}` : null,
    waves: EV_SETUP_WAVES,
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

  const rawDispatch = useCallback(
    (action: EverdellAction) => {
      setErrorMsg(null);
      try {
        if (isLan) {
          lan.mutateShared((cur) => applyEverdellAction(cur, action));
        } else {
          setGameState((cur) => (cur ? applyEverdellAction(cur, action) : cur));
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Illegal action.');
      }
    },
    [isLan, lan]
  );

  // Human play-card clicks with a real payment/target choice open the choice
  // modal first; AI actions already carry explicit fields and pass through.
  const dispatchAction = useCallback(
    (action: EverdellAction) => {
      if (
        action.type === 'play-card' && isMyTurn && state && me &&
        action.payOccupied === undefined && !action.sacrificeUid && !action.targetOpponentId && !action.judgeSwap
      ) {
        const defId = action.source === 'hand' ? me.hand[action.index] : state.meadow[action.index];
        const def = defId ? EVERDELL_CARD_MAP[defId] : null;
        if (def) {
          const hasNonZeroCost = def.cost.twig + def.cost.resin + def.cost.pebble + def.cost.berry > 0;
          const needsChoice =
            def.id === 'fool' ||
            Boolean(findFreeOccupationCard(me, def)) ||
            (def.kind === 'construction' && hasCardInCity(me, 'crane')) ||
            (def.kind === 'critter' && hasCardInCity(me, 'innkeeper')) ||
            (hasCardInCity(me, 'judge') && hasNonZeroCost);
          if (needsChoice) {
            setPlayChoice({ source: action.source, index: action.index });
            return;
          }
        }
      }
      rawDispatch(action);
    },
    [rawDispatch, isMyTurn, state, me]
  );

  useEffect(() => {
    if (!state || state.phase !== 'playing' || !isHost || setupAnim.isAnimating) return;
    const cur = state.players[state.activePlayerIndex];
    if (!cur?.isAi) return;
    const t = window.setTimeout(() => {
      dispatchAction(chooseEverdellAiAction(state));
    }, 500);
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
        if (playChoice) { setPlayChoice(null); return; }
        if (peeking) { setPeeking(false); return; }
        if (inspectTarget) { setInspectTarget(null); return; }
        if (hotkeysOpen) { setHotkeysOpen(false); return; }
        if (logOpen) { setLogOpen(false); return; }
        if (activeCutscene && activeCutscene.kind !== 'game-over') { setDismissedEventId(activeCutscene.id); return; }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '?') { setHotkeysOpen((v) => !v); return; }
      if (e.key.toLowerCase() === 'p' && activeCutscene) { setPeeking((v) => !v); return; }
      if (!state) return;
      if (e.key.toLowerCase() === 'g') { setInspectTarget((c) => (c?.kind === 'guide' ? null : { kind: 'guide' })); return; }
      if (e.key.toLowerCase() === 'l') { setLogOpen((v) => !v); return; }
      if (!isMyTurn || state.pending) return;
      if (e.key.toLowerCase() === 's' && me && me.availableWorkers === 0) {
        dispatchAction({ type: 'prepare-season' });
      }
      if (/^[1-8]$/.test(e.key) && me) {
        const idx = Number(e.key) - 1;
        if (canPlayCard(state, me, 'hand', idx).ok) {
          dispatchAction({ type: 'play-card', source: 'hand', index: idx });
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [state, isMyTurn, peeking, inspectTarget, hotkeysOpen, logOpen, activeCutscene, me, dispatchAction, playChoice]);

  const handleStartLocal = () => {
    const seed = resolveGameSeed(seedInput);
    const orderedClans = [...EV_CLANS.slice(myClanIdx), ...EV_CLANS.slice(0, myClanIdx)];
    const aiNames = ['Bramble', 'Acorn', 'Thistle'];
    const seats: EverdellSeatConfig[] = Array.from({ length: playerCount }, (_, idx) => ({
      id: `p${idx}`,
      name: mode === 'local' ? `Player ${idx + 1}` : idx === 0 ? 'You' : aiNames[(idx - 1) % aiNames.length],
      color: orderedClans[idx].color,
      clan: orderedClans[idx].name,
      isAi: mode === 'ai' && idx > 0,
      aiDifficulty,
    }));
    setGameState(createEverdellGame(seats, seed));
    setDismissedEventId(0);
    setViewingIdx(null);
    setLogOpen(false);
    setPeeking(false);
  };

  const handleStartLan = async () => {
    const seed = resolveGameSeed(seedInput);
    const members = lan.lobby?.members ?? [];
    if (members.length < 2) return;
    const seats: EverdellSeatConfig[] = members.map((m, idx) => ({
      id: `p${idx}`,
      name: m.name || `Player ${idx + 1}`,
      color: EV_CLANS[idx % EV_CLANS.length].color,
      clan: EV_CLANS[idx % EV_CLANS.length].name,
      isAi: false,
      aiDifficulty,
    }));
    const owners: Record<string, string> = {};
    members.forEach((m, idx) => { owners[`p${idx}`] = m.clientId; });
    await lan.startGame(createEverdellGame(seats, seed), owners);
  };

  // ── Setup Screen ──
  if (!state) {
    return (
      <div
        className="ev-setup-root"
        style={{ backgroundImage: `linear-gradient(180deg, rgba(12,20,12,0.7), rgba(10,16,10,0.92)), url(${EV_ASSETS.tabletop})` }}
      >
        <div className="ev-setup-card">
          <div className="ev-setup-hero">
            <img src={EV_ASSETS.cover} alt="Everdell" />
            <div>
              <span className="ev-eyebrow">Official Steam Workshop Edition</span>
              <h1>Everdell</h1>
              <p>Lead your critter clan across four seasons. Place workers in the valley, build a 15-card woodland city, unlock Occupied-Token free Critters, and claim wondrous Events!</p>
            </div>
          </div>

          <div className="ev-mode-tabs" role="tablist">
            {([['ai', 'vs AI'], ['local', 'Hot-Seat'], ['lan', 'LAN Room']] as const).map(([m, lbl]) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} className={`ev-mode-btn ${mode === m ? 'is-active' : ''}`} onClick={() => setMode(m)}>
                {lbl}
              </button>
            ))}
          </div>

          {mode !== 'lan' ? (
            <>
              <div className="ev-setup-grid">
                <label className="ev-field">
                  <span>Players</span>
                  <div className="ev-seg">
                    {[2, 3, 4].map((n) => (
                      <button key={n} type="button" className={playerCount === n ? 'is-active' : ''} onClick={() => setPlayerCount(n)}>
                        {n}P
                      </button>
                    ))}
                  </div>
                </label>

                {mode === 'ai' && (
                  <label className="ev-field">
                    <span>AI Difficulty</span>
                    <div className="ev-seg">
                      {(['casual', 'sharp'] as const).map((d) => (
                        <button key={d} type="button" className={aiDifficulty === d ? 'is-active' : ''} onClick={() => setAiDifficulty(d)}>
                          {d === 'casual' ? 'Casual' : 'Sharp'}
                        </button>
                      ))}
                    </div>
                  </label>
                )}

                <div className="ev-field is-wide">
                  <span>Your Clan</span>
                  <div className="ev-seg is-wrap">
                    {EV_CLANS.map((c, idx) => (
                      <button key={c.name} type="button" className={myClanIdx === idx ? 'is-active' : ''} onClick={() => setMyClanIdx(idx)}>
                        <i className="ev-swatch" style={{ background: c.color }} /> {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <SeedInputRow value={seedInput} onChange={setSeedInput} />

              <div className="ev-setup-actions">
                <button type="button" className="ev-btn" onClick={onBackHome}>Back to Hub</button>
                <button type="button" className="ev-btn is-primary" onClick={handleStartLocal}>Start Everdell</button>
              </div>
            </>
          ) : (
            <div className="ev-lan-box">
              {!lan.roomId ? (
                <>
                  <label className="ev-field">
                    <span>Display Name</span>
                    <input type="text" value={lanPlayerName} onChange={(e) => setLanPlayerName(e.target.value)} />
                  </label>
                  <div className="ev-setup-actions">
                    <button type="button" className="ev-btn" onClick={onBackHome}>Back to Hub</button>
                    <button type="button" className="ev-btn is-primary" onClick={() => void lan.createLobby(generateNumericRoomCode('EV-', 1000, 9000), lanPlayerName)}>
                      Create LAN Room
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>Room: <strong>{lan.roomId}</strong> ({lan.lobby?.members.length ?? 0} joined)</p>
                  <div className="ev-setup-actions">
                    <button type="button" className="ev-btn" onClick={() => void lan.leaveRoom()}>Leave Room</button>
                    {isHost && (
                      <button type="button" className="ev-btn is-primary" disabled={(lan.lobby?.members.length ?? 0) < 2} onClick={() => void handleStartLan()}>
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
        { id: 'rules', label: 'Rules & Pairings (G)', icon: <BookOpen size={15} />, onClick: () => setInspectTarget({ kind: 'guide' }) },
        { id: 'hotkeys', label: 'Hotkeys (?)', icon: <Keyboard size={15} />, onClick: () => setHotkeysOpen(true) },
      ]}
      onNewGame={isLan ? undefined : () => setGameState(null)}
      onBackHome={onBackHome}
    />
  );

  const scores = scoreEverdellGame(state);
  const viewed = viewingIdx !== null ? state.players[viewingIdx] : me!;
  const showPending = Boolean(state.pending && isMyTurn && state.pending.playerId === me!.id);

  return (
    <div
      className="ev-shell"
      style={{ backgroundImage: `linear-gradient(180deg, rgba(12,20,12,0.48), rgba(10,16,10,0.72)), url(${EV_ASSETS.tabletop})` }}
    >
      {isPhone ? (
        <EverdellPhone
          state={state}
          me={me!}
          isMyTurn={isMyTurn}
          menu={gameMenu}
          onDispatch={dispatchAction}
          onInspectCard={(def) => setInspectTarget({ kind: 'card', def })}
          onOpenLog={() => setLogOpen(true)}
        />
      ) : (
        <div className="ev-desktop">
          {/* Top Flow Bar */}
          <header className="ev-topbar">
            <div className="ev-brand">
              <strong>Everdell</strong>
              <span className="ev-chip">{me!.season.toUpperCase()}</span>
              <span className="ev-chip is-muted">Workers {me!.availableWorkers}/{me!.totalWorkers}</span>
              <div className="ev-res-bar">
                {RESOURCE_LIST.map((r) => (
                  <span key={r} className="ev-rpill" title={RESOURCE_LABEL[r]}>
                    <img src={EV_ASSETS.tokens[r]} alt={r} />
                    {me!.resources[r]}
                  </span>
                ))}
                <span className="ev-rpill is-vp" title="VP Tokens">
                  <img src={EV_ASSETS.tokens.vp} alt="VP" />
                  {me!.vpTokens}
                </span>
              </div>
            </div>

            <div className="ev-players-strip">
              {state.players.map((p, idx) => {
                const sc = scores.find((s) => s.playerId === p.id)?.total ?? 0;
                const isAct = state.activePlayerIndex === idx && state.phase === 'playing';
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`ev-player-pill ${isAct ? 'is-turn' : ''} ${viewingIdx === idx ? 'is-viewing' : ''}`}
                    onClick={() => setViewingIdx(p.id === me!.id ? null : idx)}
                  >
                    <i className="ev-swatch" style={{ background: p.color }} />
                    <span>{p.name}</span>
                    <span className="ev-sub-tag">{p.season.slice(0, 3)} {p.availableWorkers}w</span>
                    <strong>{sc}</strong>
                  </button>
                );
              })}
            </div>

            <div className="ev-top-actions">
              <button type="button" className="ev-icon-btn" onClick={() => setLogOpen((v) => !v)} aria-label="Toggle Chronicle log">
                <ScrollText size={16} />
                <span className="ev-badge">{state.log.length}</span>
              </button>
              {gameMenu}
            </div>
          </header>

          {/* Action Ribbon */}
          <div className="ev-ribbon">
            <div>
              {state.phase === 'finished' ? (
                <span><Trophy size={15} /> Game Over! Final scores tallied.</span>
              ) : !isMyTurn ? (
                <span><strong className="ev-ai-tag">{activePlayer?.isAi ? 'AI TURN' : 'WAITING'}</strong> {activePlayer?.name} is taking a turn...</span>
              ) : me!.availableWorkers === 0 ? (
                <span><strong>All workers placed!</strong> Play any affordable card or prepare for the next season.</span>
              ) : (
                <span><strong>Your turn:</strong> Place a worker on the Valley board, or play a glowing card from your Hand or Meadow.</span>
              )}
              {errorMsg && <span className="ev-err"> {errorMsg}</span>}
            </div>
            <div className="ev-ribbon-ctas">
              {state.phase === 'finished' && (
                <button type="button" className="ev-btn-xs is-primary" onClick={() => setDismissedEventId(0)}>
                  <Trophy size={14} /> Final Scores
                </button>
              )}
              {isMyTurn && me!.availableWorkers === 0 && !state.pending && me!.season !== 'finished' && (
                <button type="button" className="ev-btn-xs is-primary" onClick={() => dispatchAction({ type: 'prepare-season' })}>
                  <Sun size={14} /> Prepare for Season (S)
                </button>
              )}
            </div>
          </div>

          {/* Main Workspace: Real Valley Board (left) | City + Hand (right) */}
          <div className="ev-workspace">
            <main className={`ev-board-col ${setupAnim.waveClass('board')}`}>
              <EverdellBoard
                state={state}
                me={me!}
                interactive={isMyTurn}
                onPlaceBasic={(locationId) => dispatchAction({ type: 'place-basic', locationId })}
                onPlaceForest={(forestId) => dispatchAction({ type: 'place-forest', forestId })}
                onPlaceJourney={(slotVp) => dispatchAction({ type: 'place-journey', slotVp })}
                onClaimBasicEvent={(eventId) => dispatchAction({ type: 'claim-basic-event', eventId })}
                onClaimSpecialEvent={(eventId) => dispatchAction({ type: 'claim-special-event', eventId })}
                onPlayMeadow={(index) => dispatchAction({ type: 'play-card', source: 'meadow', index })}
                onInspectCard={(def) => setInspectTarget({ kind: 'card', def })}
                onInspectForest={(def) => setInspectTarget({ kind: 'forest', def })}
                onInspectEvent={(def) => setInspectTarget({ kind: 'event', def })}
              />
            </main>

            <aside className={`ev-side-col ${setupAnim.waveClass('hand')}`}>
              <section className="ev-panel">
                <div className="ev-panel-head">
                  <h3>{viewed.id === me!.id && viewingIdx === null ? 'Your City' : `${viewed.name}'s City`} ({citySpacesUsed(viewed.city)}/{CITY_LIMIT})</h3>
                  {viewingIdx !== null && (
                    <button type="button" className="ev-btn-xs" onClick={() => setViewingIdx(null)}>My City</button>
                  )}
                </div>
                <div className="ev-city-grid">
                  {viewed.city.length === 0 ? (
                    <span className="ev-empty-txt">No cards built yet.</span>
                  ) : (
                    viewed.city.map((c) => {
                      const def = EVERDELL_CARD_MAP[c.defId];
                      if (!def) return null;
                      const openLegal =
                        isMyTurn &&
                        !state.pending &&
                        me!.availableWorkers > 0 &&
                        def.category === 'red' &&
                        (viewed.id === me!.id || def.openDestination);
                      return (
                        <div key={c.uid} className={`ev-card-wrap is-city ${openLegal ? 'is-playable' : ''}`}>
                          <button
                            type="button"
                            className="ev-card-btn"
                            onClick={() => {
                              if (openLegal) {
                                dispatchAction({ type: 'place-city-dest', ownerId: viewed.id, cardUid: c.uid });
                              } else {
                                setInspectTarget({ kind: 'card', def });
                              }
                            }}
                          >
                            <img src={def.image} alt={def.name} />
                            {c.occupied && <span className="ev-occ-dot" title="Occupied">●</span>}
                            {c.workers.length > 0 && <span className="ev-w-dot">{c.workers.length}w</span>}
                          </button>
                          <button type="button" className="ev-mini-info" aria-label={`Inspect ${def.name}`} onClick={() => setInspectTarget({ kind: 'card', def })}>
                            i
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              <section className="ev-panel ev-hand-panel">
                <div className="ev-panel-head">
                  <h3>Your Hand ({me!.hand.length}/{HAND_LIMIT})</h3>
                  <span className="ev-panel-hint">Deck: {state.deck.length}</span>
                </div>
                <div className="ev-hand-grid">
                  {me!.hand.map((cid, idx) => {
                    const def = EVERDELL_CARD_MAP[cid];
                    if (!def) return null;
                    const check = isMyTurn && !state.pending ? canPlayCard(state, me!, 'hand', idx) : { ok: false };
                    return (
                      <div key={`${cid}-${idx}`} className={`ev-card-wrap ${check.ok ? 'is-playable' : ''}`}>
                        <button
                          type="button"
                          className="ev-card-btn"
                          disabled={!check.ok}
                          onClick={() => dispatchAction({ type: 'play-card', source: 'hand', index: idx })}
                          title={check.freeVia ? `FREE via ${check.freeVia}!` : check.reason ?? def.name}
                        >
                          <img src={def.image} alt={def.name} />
                          {check.freeVia && <span className="ev-free-tag">FREE</span>}
                        </button>
                        <button type="button" className="ev-mini-info" aria-label={`Inspect ${def.name}`} onClick={() => setInspectTarget({ kind: 'card', def })}>
                          i
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            </aside>
          </div>
        </div>
      )}

      {/* Explicit play-card payment/target choice (Occupied / Crane / Innkeeper / Fool) */}
      {playChoice && state && me && (() => {
        const defId = playChoice.source === 'hand' ? me.hand[playChoice.index] : state.meadow[playChoice.index];
        const def = defId ? EVERDELL_CARD_MAP[defId] : null;
        if (!def) return null;
        const freeCard = def.id === 'fool' ? null : findFreeOccupationCard(me, def);
        const craneCard = def.kind === 'construction' ? me.city.find((c) => c.defId === 'crane') : undefined;
        const innkeeperCard = def.kind === 'critter' ? me.city.find((c) => c.defId === 'innkeeper') : undefined;
        const hasJudge = hasCardInCity(me, 'judge');
        const normalOk = canAfford(me.resources, def.cost, 0, 0);
        const judgeSwaps = hasJudge ? getLegalJudgeSwaps(me.resources, def.cost, 0, 0) : [];
        const craneOk = craneCard ? canAfford(me.resources, def.cost, 3, 0) : false;
        const innOk = innkeeperCard ? canAfford(me.resources, def.cost, 0, 3) : false;
        const confirm = (extra: { payOccupied?: boolean; sacrificeUid?: string; targetOpponentId?: string; judgeSwap?: { give: Resource; for: Resource } }) => {
          setPlayChoice(null);
          rawDispatch({ type: 'play-card', source: playChoice.source, index: playChoice.index, ...extra });
        };
        return (
          <div className="ev-modal-backdrop" role="dialog" aria-modal="true" aria-label={`How to play ${def.name}`}>
            <div className="ev-modal-card">
              <div className="ev-modal-head">
                <h2>Play {def.name}?</h2>
                <button type="button" className="ev-btn-xs" onClick={() => setPlayChoice(null)} aria-label="Close play choices">
                  Cancel
                </button>
              </div>
              <p className="ev-rule-p">{def.text}</p>
              {def.id === 'fool' ? (
                <div className="ev-choice-row">
                  {state.players.filter((p) => p.id !== me.id).map((opp) => {
                    const full = citySpacesUsed(opp.city) >= CITY_LIMIT;
                    const hasFool = hasCardInCity(opp, 'fool');
                    const legal = !full && !hasFool;
                    return (
                      <button
                        key={opp.id}
                        type="button"
                        className="ev-btn is-choice"
                        disabled={!legal}
                        title={full ? 'City is full (15/15)' : hasFool ? 'Already has a Fool' : undefined}
                        onClick={() => confirm({ targetOpponentId: opp.id })}
                      >
                        Give Fool to {opp.name}{full ? ' — city full' : hasFool ? ' — already has Fool' : ''}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="ev-choice-row">
                  {freeCard && (
                    <button type="button" className="ev-btn is-choice" onClick={() => confirm({ payOccupied: true })}>
                      Play FREE via {EVERDELL_CARD_MAP[freeCard.defId]?.name} (uses Occupied token)
                    </button>
                  )}
                  <button
                    type="button"
                    className="ev-btn is-choice"
                    disabled={!normalOk}
                    title={normalOk ? undefined : 'Not enough resources'}
                    onClick={() => confirm({})}
                  >
                    Pay full cost{normalOk ? '' : ' — not enough resources'}
                  </button>
                  {craneCard && (
                    <button
                      type="button"
                      className="ev-btn is-choice"
                      disabled={!craneOk}
                      title={craneOk ? undefined : 'Still not enough resources with Crane'}
                      onClick={() => confirm({ sacrificeUid: craneCard.uid })}
                    >
                      Discard Crane (−3 cost)
                    </button>
                  )}
                  {innkeeperCard && (
                    <button
                      type="button"
                      className="ev-btn is-choice"
                      disabled={!innOk}
                      title={innOk ? undefined : 'Still not enough resources with Innkeeper'}
                      onClick={() => confirm({ sacrificeUid: innkeeperCard.uid })}
                    >
                      Discard Innkeeper (−3 Berries)
                    </button>
                  )}
                  {judgeSwaps.map((sw) => (
                    <button
                      key={`${sw.give}-${sw.for}`}
                      type="button"
                      className="ev-btn is-choice"
                      onClick={() => confirm({ judgeSwap: sw })}
                    >
                      Judge swap: pay 1 {sw.give} instead of 1 {sw.for}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Explicit PendingChoice Modal (Works on BOTH Desktop & Phone!) */}
      {showPending && state.pending && (
        <div className="ev-modal-backdrop" role="dialog" aria-modal="true" aria-label="Resolve Choice">
          <div className="ev-modal-card">
            <div className="ev-modal-head">
              <h2>Action Choice</h2>
              <button type="button" className="ev-btn-xs" onClick={() => dispatchAction({ type: 'resolve-skip' })}>
                Done / Skip
              </button>
            </div>
            <p className="ev-rule-p">{state.pending.reason}</p>

            {state.pending.kind === 'choose-any-resource' && (
              <div className="ev-choice-row">
                {RESOURCE_LIST.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className="ev-btn is-choice"
                    onClick={() => dispatchAction({ type: 'resolve-any-resource', resource: r })}
                  >
                    <img src={EV_ASSETS.tokens[r]} alt={r} /> +1 {RESOURCE_LABEL[r]}
                  </button>
                ))}
              </div>
            )}

            {state.pending.kind === 'summer-meadow' && (
              <div className="ev-ph-cards">
                {state.meadow.map((cid, idx) => {
                  const def = cid ? EVERDELL_CARD_MAP[cid] : null;
                  if (!def) return null;
                  return (
                    <button
                      key={`${cid}-${idx}`}
                      type="button"
                      className="ev-card-btn ev-pick-card"
                      onClick={() => dispatchAction({ type: 'resolve-summer-meadow', meadowIndex: idx })}
                    >
                      <img src={def.image} alt={def.name} />
                    </button>
                  );
                })}
              </div>
            )}

            {(state.pending.kind === 'haven-discard' ||
              state.pending.kind === 'journey-discard' ||
              state.pending.kind === 'discard-draw' ||
              state.pending.kind === 'discard-for-any' ||
              state.pending.kind === 'discard-for-vp') && (
              <div className="ev-ph-cards">
                {me!.hand.map((cid, idx) => {
                  const def = EVERDELL_CARD_MAP[cid];
                  if (!def) return null;
                  return (
                    <button
                      key={`${cid}-${idx}`}
                      type="button"
                      className="ev-card-btn ev-pick-card"
                      onClick={() => dispatchAction({ type: 'resolve-discard-hand', handIndex: idx })}
                    >
                      <img src={def.image} alt={def.name} />
                    </button>
                  );
                })}
              </div>
            )}

            {state.pending.kind === 'ranger-move' && (() => {
              const spots = getPlacedWorkerSpots(state, me!.id);
              const spotLabel = (s: RangerSpotRef): string => {
                if (s.zone === 'basic') return BASIC_LOCATIONS.find((b) => b.id === s.id)?.label ?? s.id;
                if (s.zone === 'forest') return FOREST_LOC_MAP[s.id]?.name ?? s.id;
                const ow = state.players.find((pl) => pl.id === s.ownerId);
                const c = ow?.city.find((x) => x.uid === s.cardUid);
                return `${ow?.name ?? ''}: ${c ? EVERDELL_CARD_MAP[c.defId]?.name ?? c.defId : s.cardUid}`;
              };
              const isSame = (a: RangerSpotRef, b: RangerSpotRef) =>
                a.zone === b.zone &&
                ((a.zone === 'basic' && b.zone === 'basic' && a.id === b.id) ||
                  (a.zone === 'forest' && b.zone === 'forest' && a.id === b.id) ||
                  (a.zone === 'city' && b.zone === 'city' && a.ownerId === b.ownerId && a.cardUid === b.cardUid));
              if (!rangerFrom) {
                return (
                  <div className="ev-choice-row">
                    {spots.map((s, i) => (
                      <button
                        key={`${s.zone}-${i}`}
                        type="button"
                        className="ev-btn is-choice"
                        onClick={() => setRangerFrom(s)}
                      >
                        Move worker from: {spotLabel(s)}
                      </button>
                    ))}
                  </div>
                );
              }
              const dests: RangerSpotRef[] = [
                ...BASIC_LOCATIONS.filter(
                  (b) => (b.shared || (state.basicWorkers[b.id] ?? []).length === 0) && !isSame(rangerFrom, { zone: 'basic', id: b.id })
                ).map((b) => ({ zone: 'basic' as const, id: b.id })),
                ...state.forestIds
                  .filter((fid) => {
                    const maxW = state.players.length === 4 ? 2 : 1;
                    const ws = state.forestWorkers[fid] ?? [];
                    return ws.length < maxW && !(state.players.length === 4 && ws.includes(me!.id)) && !isSame(rangerFrom, { zone: 'forest', id: fid });
                  })
                  .map((fid) => ({ zone: 'forest' as const, id: fid })),
              ];
              return (
                <div className="ev-choice-row">
                  <button type="button" className="ev-btn-xs" onClick={() => setRangerFrom(null)}>
                    ← Pick different worker
                  </button>
                  {dests.map((d, i) => (
                    <button
                      key={`${d.zone}-${i}`}
                      type="button"
                      className="ev-btn is-choice"
                      onClick={() => {
                        const from = rangerFrom;
                        setRangerFrom(null);
                        dispatchAction({ type: 'resolve-ranger-move', from, to: d });
                      }}
                    >
                      Move to: {spotLabel(d)}
                    </button>
                  ))}
                </div>
              );
            })()}

            {state.pending.kind === 'spend-for-vp' && (() => {
              const sp = state.pending;
              const vpPer = sp.vpPerUnit ?? 1;
              const cap = Math.min(sp.maxAmount, me!.resources[sp.resource]);
              const opps = state.players.filter((pl) => pl.id !== me!.id);
              return (
                <div className="ev-ph-res-grid">
                  {Array.from({ length: cap + 1 }, (_, amt) => {
                    const label =
                      amt === 0
                        ? `Skip (0 VP)`
                        : `${sp.giveToOpponent ? 'Give' : 'Spend'} ${amt} ${sp.resource} → +${amt * vpPer} VP`;
                    return (
                      <button
                        key={amt}
                        type="button"
                        className="ev-btn-gold"
                        onClick={() =>
                          dispatchAction({
                            type: 'resolve-amount',
                            amount: amt,
                            ...(sp.giveToOpponent && opps[0] ? { targetOpponentId: opps[0].id } : {}),
                          })
                        }
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            {state.pending.kind === 'copy-green' && (() => {
              const cg = state.pending;
              const owners =
                cg.ownerId === 'any'
                  ? state.players.filter((pl) => pl.id !== me!.id)
                  : state.players.filter((pl) => pl.id === cg.ownerId);
              return (
                <div className="ev-ph-cards">
                  {owners.flatMap((pl) =>
                    pl.city
                      .filter(
                        (c) =>
                          c.uid !== cg.excludeUid &&
                          c.defId !== cg.excludeDefId &&
                          EVERDELL_CARD_MAP[c.defId]?.category === 'green'
                      )
                      .map((c) => {
                        const def = EVERDELL_CARD_MAP[c.defId]!;
                        return (
                          <button
                            key={c.uid}
                            type="button"
                            className="ev-card-btn ev-pick-card"
                            title={cg.ownerId === 'any' ? `${pl.name}: ${def.name}` : def.name}
                            onClick={() => dispatchAction({ type: 'resolve-select-city-card', cardUid: c.uid })}
                          >
                            <img src={def.image} alt={def.name} />
                          </button>
                        );
                      })
                  )}
                </div>
              );
            })()}

            {state.pending.kind === 'ruins-target' && (
              <div className="ev-ph-cards">
                {me!.city
                  .filter((c) => EVERDELL_CARD_MAP[c.defId]?.kind === 'construction')
                  .map((c) => {
                    const def = EVERDELL_CARD_MAP[c.defId]!;
                    return (
                      <button
                        key={c.uid}
                        type="button"
                        className="ev-card-btn ev-pick-card"
                        onClick={() => dispatchAction({ type: 'resolve-select-city-card', cardUid: c.uid })}
                      >
                        <img src={def.image} alt={def.name} />
                      </button>
                    );
                  })}
              </div>
            )}

            {state.pending.kind === 'free-play-revealed' && (() => {
              const fp = state.pending;
              return (
                <div className="ev-ph-cards">
                  {fp.cards.map((cid, idx) => {
                    const def = EVERDELL_CARD_MAP[cid];
                    if (!def) return null;
                    const legal = def.baseVp <= fp.maxCost;
                    return (
                      <button
                        key={`${cid}-${idx}`}
                        type="button"
                        disabled={!legal}
                        className="ev-card-btn ev-pick-card"
                        onClick={() => dispatchAction({ type: 'resolve-free-revealed', pickIndex: idx })}
                      >
                        <img src={def.image} alt={def.name} />
                      </button>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      <SetupStageToast setup={setupAnim} />

      {aiToast && !logOpen && (
        <div className="ev-ai-toast" role="status" aria-live="polite">{aiToast}</div>
      )}

      {logOpen && (
        <div className="ev-drawer-backdrop" onClick={() => setLogOpen(false)}>
          <div className="ev-drawer" role="dialog" aria-modal="true" aria-label="Everdell Chronicle Log" onClick={(e) => e.stopPropagation()}>
            <div className="ev-modal-head">
              <h2>Chronicle</h2>
              <button type="button" className="ev-icon-btn" onClick={() => setLogOpen(false)} aria-label="Close Chronicle log">
                <X size={18} />
              </button>
            </div>
            <ul className="ev-log-list">
              {[...state.log].reverse().map((e) => (
                <li key={e.id}><span className="ev-log-t">T{e.turn}</span> <strong>{e.playerName}</strong> {e.text}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <EverdellHelpCard target={inspectTarget} onClose={() => setInspectTarget(null)} />

      {hotkeysOpen && (
        <HotkeysGuideModal title="Everdell Hotkeys" shortcuts={EV_HOTKEYS} onClose={() => setHotkeysOpen(false)} />
      )}

      {activeCutscene && (
        <CombatCutsceneModal
          stay={activeCutscene.kind === 'game-over'}
          kicker={activeCutscene.kind === 'game-over' ? 'FINAL SCORING' : activeCutscene.kind === 'season' ? 'NEW SEASON' : 'EVENT ACHIEVED'}
          title={activeCutscene.title}
          subtitle={activeCutscene.summary}
          accentColor="#f59e0b"
          peekBoard={peeking}
          onTogglePeek={() => setPeeking((v) => !v)}
          onDisableCutscenes={() => { setCutscenesEnabled(false); setPeeking(false); setDismissedEventId(activeCutscene.id); }}
          onClose={() => { setPeeking(false); setDismissedEventId(activeCutscene.id); }}
        >
          {activeCutscene.kind === 'game-over' && state.scores ? (
            <table className="ev-final-table">
              <thead>
                <tr><th>Player</th><th>Cards</th><th>Tokens</th><th>Prosperity</th><th>Events</th><th>Journey</th><th>Total</th></tr>
              </thead>
              <tbody>
                {[...state.scores].sort((a, b) => b.total - a.total || b.eventsCount - a.eventsCount || b.leftoverResources - a.leftoverResources).map((s) => (
                  <tr key={s.playerId} className={state.winners.includes(s.playerId) ? 'is-winner' : ''}>
                    <td>{s.name}</td><td>{s.cardsBase}</td><td>{s.vpTokens}</td><td>{s.prosperity}</td><td>{s.basicEvents + s.specialEvents}</td><td>{s.journey}</td><td><strong>{s.total}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeCutscene.image ? (
            <div className="ev-event-art"><img src={activeCutscene.image} alt={activeCutscene.title} /></div>
          ) : null}
        </CombatCutsceneModal>
      )}
    </div>
  );
};
