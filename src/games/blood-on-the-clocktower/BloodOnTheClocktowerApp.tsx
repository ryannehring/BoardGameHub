import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  Crosshair,
  Eye,
  EyeOff,
  Gavel,
  Hand,
  Keyboard,
  Maximize2,
  Minimize2,
  Moon,
  Play,
  QrCode as QrCodeIcon,
  ScrollText,
  Send,
  Shield,
  Skull,
  Smartphone,
  Sparkles,
  Sun,
  Tv,
  Users,
  X,
} from 'lucide-react';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { JackboxJoinCard } from '../../hub/JackboxJoinCard';
import {
  buildJackboxJoinUrl,
  generateShortRoomCode,
  getViewModeFromUrl,
  setViewModeParam,
  type JackboxViewMode,
} from '../../hub/lanNetwork';
import { generateCryptoSeed, resolveGameSeed } from '../../hub/random';
import { SeedInputRow } from '../../hub/SeedControls';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import {
  runAiDayChatter,
  runAiDayTurn,
  runAiNightStep,
  runAiVotingStep,
} from './ai';
import { BOTC_ASSETS, getTeamTokenAsset } from './assets';
import { BotcHelpCard } from './BotcHelpCard';
import { BotcPhoneView } from './BotcPhoneView';
import { CHARACTERS, DEFAULT_VILLAGER_NAMES, getDistribution, SCRIPTS, TEAM_META } from './data';
import {
  advanceToDawn,
  canPlayerVote,
  castVote,
  createBotcGame,
  declareSlayerShot,
  endDayToNight,
  getPlayerById,
  getRequiredNightChoice,
  openNomination,
  postPublicSpeech,
  resolveNightActions,
  storytellerToggleStatus,
  submitNightAction,
  tallyNominationVote,
} from './engine';
import { runScriptAiMove, skipPrompt } from './scriptAi';
import { byId, displayAlive, isTraveller, teamOf } from './scriptCore';
import {
  callExile,
  endDayBlock,
  exileBlock,
  nominationBlock,
  nomineeBlock,
  shownVotes,
} from './scriptEngine';
import {
  cardAlignment,
  ScriptGrimoire,
  ScriptPicker,
  ScriptPlayerPanel,
  selfNote,
  togglePick,
  TravellerOptions,
  TravellerPicker,
} from './ScriptPanels';
import { TownSquareBoard } from './TownSquareBoard';
import type { BotcGameState, CharacterId, PlayerState, ScriptId, StorytellerMode } from './types';
import './bloodOnTheClocktower.css';

const GAME_ID = 'blood-on-the-clocktower';

function isScreenLobbyMember(
  m: { clientId: string; meta?: Record<string, unknown> },
  lobby: { hostClientId: string; settings?: Record<string, unknown> } | null
): boolean {
  return (
    Boolean(m.meta?.isScreen) ||
    (Boolean(lobby?.settings?.isJackboxScreen) && m.clientId === lobby?.hostClientId)
  );
}

const HOTKEYS: HotkeySpec[] = [
  { keys: ['Q'], label: 'Show / hide Phone Join QR code (TV Room)' },
  { keys: ['G'], label: 'Open Script & Rules' },
  { keys: ['L'], label: 'Toggle Town Chronicle drawer' },
  { keys: ['P'], label: 'Peek Board during Cutscene' },
  { keys: ['1–9', 'Enter'], label: 'Choose and confirm when the app asks you something' },
  { keys: ['Esc'], label: 'Close open modal or drawer' },
  { keys: ['?'], label: 'Show keyboard hotkeys guide' },
];

export const BloodOnTheClocktowerApp: React.FC<GameAppProps> = ({
  initialRoomCode,
  onBackHome,
}) => {
  const [viewMode, setViewMode] = useState<JackboxViewMode | null>(() => {
    const fromUrl = getViewModeFromUrl();
    if (fromUrl) return fromUrl;
    return initialRoomCode ? 'phone' : null;
  });

  const [state, setState] = useState<BotcGameState | null>(null);
  const [localMode, setLocalMode] = useState<'solo' | 'sandbox' | null>(null);

  // Setup inputs
  const [soloPlayerCount, setSoloPlayerCount] = useState(7);
  const [soloName, setSoloName] = useState('You');
  const [seedText, setSeedText] = useState<string>('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinNameInput, setJoinNameInput] = useState('');
  const [tvRoomCode, setTvRoomCode] = useState(() => generateShortRoomCode());
  const [tvAiFillCount, setTvAiFillCount] = useState(0);
  const [tvStorytellerMode, setTvStorytellerMode] = useState<StorytellerMode>('auto');
  const [scriptId, setScriptId] = useState<ScriptId>('trouble-brewing');
  const [aiTravellers, setAiTravellers] = useState<CharacterId[]>([]);
  const [myTraveller, setMyTraveller] = useState<CharacterId | ''>('');

  // UI overlays & local inspection
  const [showHelp, setShowHelp] = useState(false);
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [showChronicle, setShowChronicle] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Desktop solo interaction states
  const [roleRevealed, setRoleRevealed] = useState(true);
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [claimRole, setClaimRole] = useState<CharacterId | ''>('');
  const [speechDraft, setSpeechDraft] = useState('');
  const [actionMode, setActionMode] = useState<'inspect' | 'nominate' | 'slayer'>('inspect');

  // Cutscene management (shared Hub preference + Peek Board)
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference(GAME_ID);
  const [dismissedCutsceneId, setDismissedCutsceneId] = useState<number | null>(null);
  const [peekBoard, setPeekBoard] = useState(false);

  // Phone & touch wording: no mouse to "click", no keyboard for the hotkey hints, and the
  // side dock sits below the board instead of to its right.
  const isTouch = useIsTouch();
  const isPhone = useIsPhone();
  const pressVerb = isTouch ? 'Tap' : 'Click';

  const lan = useLanRoom<BotcGameState>({
    gameType: GAME_ID,
    initialRoomCode,
    maxPlayers: 20,
    setLocalState: setState,
    onStateSync: (synced) => {
      if (synced) setState(synced);
    },
  });

  const isHost = Boolean(lan.roomId && lan.lobby?.hostClientId === lan.clientId);
  const isTvScreen = Boolean(lan.roomId && viewMode === 'screen');
  const isPhoneClient = Boolean(lan.roomId && (viewMode === 'phone' || viewMode === 'storyteller'));

  // Keep selected targets clean across phase changes
  useEffect(() => {
    setSelectedTargets([]);
    setActionMode('inspect');
  }, [state?.day, state?.phase, state?.v2?.prompt?.id]);

  // Reset peek when a fresh cutscene arrives
  const lastCutsceneId = state?.lastCutscene?.id ?? null;
  useEffect(() => {
    if (lastCutsceneId !== null) {
      setPeekBoard(false);
    }
  }, [lastCutsceneId]);

  const mutateGame = useCallback(
    (
      updater: (prev: BotcGameState) => BotcGameState,
      canReplay?: (before: BotcGameState, current: BotcGameState) => boolean
    ) => {
      if (lan.roomId) {
        // Explicit per-action predicates only; default strict CAS prevents stale overwrites
        lan.mutateShared(updater, canReplay);
      } else {
        setState((prev) => (prev ? updater(prev) : prev));
      }
    },
    [lan]
  );

  const canReplayNight = (before: BotcGameState, cur: BotcGameState) =>
    before.phase === 'night_actions' &&
    cur.phase === 'night_actions' &&
    cur.day === before.day;
  const canReplayVote = (before: BotcGameState, cur: BotcGameState) =>
    before.phase === 'day_voting' &&
    cur.phase === 'day_voting' &&
    cur.day === before.day &&
    cur.nomination?.nomineeId === before.nomination?.nomineeId &&
    cur.nomination?.nominatorId === before.nomination?.nominatorId;
  const canReplaySpeech = (before: BotcGameState, cur: BotcGameState) =>
    before.phase === 'day_discussion' &&
    cur.phase === 'day_discussion' &&
    cur.day === before.day;

  // Guarded AI Runner: only runs locally (no room) OR on the LAN Host / TV Screen
  const aiTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!state || state.phase === 'game_over') return;
    if (lan.roomId && !isHost) return;

    // The script engine waits on one prompt at a time, by night or by day.
    const asked = state.v2?.prompt;
    if (asked) {
      if (!byId(state, asked.to)?.isAI) return;
      const timer = window.setTimeout(() => mutateGame((curr) => runAiNightStep(curr)), 420);
      return () => window.clearTimeout(timer);
    }

    const hasPendingAiNight =
      !state.v2 && (
      (state.phase === 'night_actions' && state.players.some((p) => p.isAI && !p.nightReady)) ||
      (state.phase === 'night_ravenkeeper' &&
        state.players.some(
          (p) => p.isAI && state.tonightDeaths.includes(p.id) && p.perceivedRoleId === 'ravenkeeper'
        )));

    const hasPendingAiChatter =
      state.phase === 'day_discussion' &&
      state.aiSpokeOnDay < state.day &&
      state.players.some((p) => p.isAI && p.alive);

    const hasPendingAiVotes =
      state.phase === 'day_voting' &&
      Boolean(state.nomination) &&
      state.players.some((p) => p.isAI && state.nomination!.votes[p.id] === undefined);

    if (!hasPendingAiNight && !hasPendingAiChatter && !hasPendingAiVotes) return;

    aiTimerRef.current = window.setTimeout(() => {
      mutateGame((curr) => {
        if (hasPendingAiNight) return runAiNightStep(curr);
        if (hasPendingAiChatter) return runAiDayChatter(curr);
        if (hasPendingAiVotes) return runAiVotingStep(curr);
        return curr;
      });
    }, 420);

    return () => {
      if (aiTimerRef.current !== null) window.clearTimeout(aiTimerRef.current);
    };
  }, [state, lan.roomId, isHost, mutateGame]);

  // Global Keyboard Hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShowHotkeys((v) => !v);
      } else if (k === 'g') {
        e.preventDefault();
        setShowHelp((v) => !v);
      } else if (k === 'l') {
        e.preventDefault();
        setShowChronicle((v) => !v);
      } else if (k === 'q' && lan.roomId) {
        e.preventDefault();
        setShowQrModal((v) => !v);
      } else if (e.key === 'Escape') {
        if (showQrModal) setShowQrModal(false);
        else if (showHelp) setShowHelp(false);
        else if (showHotkeys) setShowHotkeys(false);
        else if (showChronicle) setShowChronicle(false);
        else if (inspectedPlayerId) setInspectedPlayerId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lan.roomId, showQrModal, showHelp, showHotkeys, showChronicle, inspectedPlayerId]);

  // Fullscreen sync for Projector/TV mode
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Ensure TV Screen host is flagged as non-playing screen once roomId is committed
  useEffect(() => {
    if (!isTvScreen || !lan.roomId || lan.phase !== 'lobby' || !lan.lobby) return;
    const meMember = lan.lobby.members.find((m) => m.clientId === lan.clientId);
    if (meMember && !meMember.meta?.isScreen) {
      void lan.updateMember({ name: 'TV Main Screen', ready: true, meta: { isScreen: true } });
    }
  }, [isTvScreen, lan]);

  // ── LAUNCHERS ──
  const handleLaunchTvRoom = async () => {
    const code = tvRoomCode.trim().toUpperCase() || generateShortRoomCode();
    const ok = await lan.createLobby(code, 'TV Main Screen', {
      storytellerMode: tvStorytellerMode,
      isJackboxScreen: true,
      scriptId,
    });
    if (ok) {
      setViewMode('screen');
      setViewModeParam('screen');
      setLocalMode(null);
    }
  };

  const handleJoinPhoneRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    const ok = await lan.joinRoom(code, joinNameInput.trim() || 'Villager');
    if (ok) {
      setViewMode('phone');
      setViewModeParam('phone');
      setLocalMode(null);
    }
  };

  /** Seats AI Travellers evenly around the circle. */
  const seatTravellers = <T extends { name: string; isAI: boolean }>(
    seats: T[],
    ids: CharacterId[]
  ): Array<T & { travellerId?: CharacterId }> => {
    const out: Array<T & { travellerId?: CharacterId }> = [...seats];
    const names = ['Odette', 'Felix', 'Imogen', 'Caspar', 'Wren'];
    ids.forEach((travellerId, i) => {
      const guest = { id: `t${i + 1}`, name: names[i], isAI: true, travellerId };
      out.splice(Math.round(((i + 1) * out.length) / (ids.length + 1)), 0, guest as unknown as T);
    });
    return out;
  };

  const handleStartSolo = (mode: 'solo' | 'sandbox') => {
    const seats: Array<{ name: string; isAI: boolean; travellerId?: CharacterId }> = [];
    const asTraveller = mode === 'solo' && myTraveller ? myTraveller : undefined;
    if (mode === 'solo') {
      seats.push({ name: soloName.trim() || 'You', isAI: false, ...(asTraveller ? { travellerId: asTraveller } : {}) });
    }
    let idx = 0;
    while (seats.length < soloPlayerCount + (asTraveller ? 1 : 0)) {
      const candidate = DEFAULT_VILLAGER_NAMES[idx % DEFAULT_VILLAGER_NAMES.length];
      idx++;
      if (!seats.some((s) => s.name === candidate)) {
        seats.push({ name: candidate, isAI: true });
      }
    }
    const fresh = createBotcGame({
      seed: resolveGameSeed(seedText),
      storytellerMode: mode === 'sandbox' ? 'human' : 'auto',
      scriptId,
      seats: seatTravellers(
        seats,
        aiTravellers.filter((c) => c !== asTraveller).slice(0, asTraveller ? 4 : 5)
      ),
    });
    setLocalMode(mode);
    setViewMode(null);
    setViewModeParam(null);
    setDismissedCutsceneId(null);
    setState(fresh);
  };

  const handleStartTvMatch = async () => {
    if (!lan.lobby) return;
    const phoneMembers = lan.lobby.members.filter((m) => !isScreenLobbyMember(m, lan.lobby));
    const stMember =
      tvStorytellerMode === 'human'
        ? phoneMembers.find((m) => Boolean(m.meta?.isStoryteller)) ?? null
        : null;
    const humanPlayers = phoneMembers.filter((m) => m.clientId !== stMember?.clientId);

    const takenTravellers = new Set<CharacterId>();
    const seats: Array<{
      id: string;
      name: string;
      isAI: boolean;
      clientId?: string;
      travellerId?: CharacterId;
    }> = humanPlayers.map((m, i) => {
        const want = m.meta?.travellerId as CharacterId | undefined;
        const travellerId =
          want && teamOf(want) === 'traveller' && !takenTravellers.has(want) && takenTravellers.size < 5
            ? want
            : undefined;
        if (travellerId) takenTravellers.add(travellerId);
        return {
          id: `p${i + 1}`,
          name: m.name || `Player ${i + 1}`,
          isAI: false,
          clientId: m.clientId,
          ...(travellerId ? { travellerId } : {}),
        };
      });

    // Fill to at least 5 players (plus any extra AI bots requested by host)
    const targetCount =
      takenTravellers.size +
      Math.max(5, Math.min(15, seats.length - takenTravellers.size + tvAiFillCount));
    let aiIdx = 0;
    while (seats.length < targetCount) {
      const name = DEFAULT_VILLAGER_NAMES[aiIdx % DEFAULT_VILLAGER_NAMES.length];
      aiIdx++;
      if (!seats.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
        seats.push({ id: `p${seats.length + 1}`, name, isAI: true });
      }
    }

    const seatOwners: Record<string, string> = {
      __screen__: lan.clientId,
    };
    if (stMember) {
      seatOwners.__storyteller__ = stMember.clientId;
    }
    for (const s of seats) {
      if (s.clientId) seatOwners[s.id] = s.clientId;
    }

    const fresh = createBotcGame({
      seed: generateCryptoSeed(),
      storytellerMode: stMember ? 'human' : 'auto',
      storytellerClientId: stMember?.clientId ?? null,
      scriptId,
      seats: seatTravellers(
        seats.map((s) => ({
          id: s.id,
          name: s.name,
          isAI: s.isAI,
          ...(s.travellerId ? { travellerId: s.travellerId } : {}),
        })),
        aiTravellers.filter((c) => !takenTravellers.has(c)).slice(0, 5 - takenTravellers.size)
      ),
    });
    setDismissedCutsceneId(null);
    await lan.startGame(fresh, seatOwners);
  };

  const handleResetToSetup = async () => {
    if (lan.roomId) {
      await lan.leaveRoom();
    }
    setState(null);
    setLocalMode(null);
    setViewMode(null);
    setViewModeParam(null);
    setDismissedCutsceneId(null);
    setTvRoomCode(generateShortRoomCode());
  };

  // ── ROUTE 1: PHONE CONTROLLER VIEW ──
  if (isPhoneClient && lan.roomId) {
    return (
      <BotcPhoneView
        roomId={lan.roomId}
        clientId={lan.clientId}
        connected={lan.connected}
        lobbyPhase={lan.phase}
        lobby={lan.lobby}
        seatOwners={lan.seatOwners}
        controlledPlayerId={lan.controlledPlayerId}
        state={state}
        error={lan.error}
        onUpdateMember={(patch) => lan.updateMember(patch)}
        onClaimSeat={(pid, force) => lan.claimSeat(pid, force)}
        onMutateState={mutateGame}
        onSwitchToTv={() => {
          setViewMode('screen');
          setViewModeParam('screen');
        }}
        onLeaveRoom={handleResetToSetup}
      />
    );
  }

  // ── ROUTE 2: TV / PROJECTOR LOBBY (JACKBOX JOIN SCREEN) ──
  if (isTvScreen && lan.roomId && (lan.phase === 'lobby' || !state)) {
    const joinedPhones = (lan.lobby?.members ?? []).filter(
      (m) => !isScreenLobbyMember(m, lan.lobby)
    );
    const stMember =
      tvStorytellerMode === 'human'
        ? joinedPhones.find((m) => Boolean(m.meta?.isStoryteller)) ?? null
        : null;
    const phoneTravellers = joinedPhones
      .filter((m) => m.clientId !== stMember?.clientId)
      .map((m) => m.meta?.travellerId as CharacterId | undefined)
      .filter((c): c is CharacterId => Boolean(c));
    const humanSeatCount = joinedPhones.length - (stMember ? 1 : 0) - phoneTravellers.length;
    const guestCount = Math.min(
      5,
      phoneTravellers.length + aiTravellers.filter((c) => !phoneTravellers.includes(c)).length
    );
    const totalSeats = Math.max(5, Math.min(15, humanSeatCount + tvAiFillCount));
    const autoAiNeeded = Math.max(0, totalSeats - humanSeatCount);
    const dist = getDistribution(totalSeats);

    return (
      <div
        className="botc-app botc-tv-lobby-shell"
        style={{ backgroundImage: `url(${BOTC_ASSETS.bgTabletop})` }}
      >
        <header className="botc-topbar">
          <div className="botc-topbar-left">
            <img src={BOTC_ASSETS.tokens.demon} alt="" className="botc-brand-tok" />
            <div>
              <div className="botc-brand-title">Blood on the Clocktower</div>
              <div className="botc-brand-sub">TV / Projector Main Screen · {SCRIPTS[scriptId].name}</div>
            </div>
          </div>

          <div className="botc-topbar-right">
            <button
              type="button"
              className="botc-top-btn"
              onClick={toggleFullscreen}
              title="Toggle fullscreen for TV / Projector"
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen TV'}</span>
            </button>
            <GameMenu
              theme="burgundy"
              lan={{
                roomId: lan.roomId,
                connected: lan.connected,
                clientsCount: lan.clientsCount,
                url: buildJackboxJoinUrl({ gameType: GAME_ID, roomId: lan.roomId }),
              }}
              actions={[
                {
                  id: 'rules',
                  label: isTouch ? 'Script & Rules' : 'Script & Rules (G)',
                  icon: <BookOpen size={15} />,
                  onClick: () => setShowHelp(true),
                },
              ]}
              onNewGame={handleResetToSetup}
              newGameLabel="Close TV Room"
              onBackHome={onBackHome}
            />
          </div>
        </header>

        <main className="botc-tv-lobby-grid">
          {/* Left: Giant Scannable QR Code + Room Code */}
          <section className="botc-tv-lobby-left">
            <JackboxJoinCard
              gameType={GAME_ID}
              roomId={lan.roomId}
              view="phone"
              qrSize={230}
              title="Scan on Your Phone to Enter Ravenswood Bluff"
              subtitle="Keep this board projected on the main TV. Every player gets their secret role, midnight prompts, detective notebook, and voting hand privately on their phone."
            />

            <div className="botc-lobby-settings-card">
              <ScriptPicker
                value={scriptId}
                onChange={(id) => {
                  setScriptId(id);
                  void lan.updateSettings({ scriptId: id });
                }}
              />
              <div className="botc-setting-row">
                <div>
                  <strong>Storyteller Mode</strong>
                  <span>
                    {tvStorytellerMode === 'auto'
                      ? 'Auto-Storyteller runs Night & rules so everyone can play on phones.'
                      : 'One phone volunteers as Human Storyteller to run the full Grimoire.'}
                  </span>
                </div>
                <div className="botc-seg-btns">
                  <button
                    type="button"
                    className={tvStorytellerMode === 'auto' ? 'is-active' : ''}
                    onClick={() => {
                      setTvStorytellerMode('auto');
                      void lan.updateSettings({ storytellerMode: 'auto' });
                    }}
                  >
                    Auto-Storyteller
                  </button>
                  <button
                    type="button"
                    className={tvStorytellerMode === 'human' ? 'is-active' : ''}
                    onClick={() => {
                      setTvStorytellerMode('human');
                      void lan.updateSettings({ storytellerMode: 'human' });
                    }}
                  >
                    Human Storyteller
                  </button>
                </div>
              </div>

              <div className="botc-setting-row">
                <div>
                  <strong>AI Villager Fill ({autoAiNeeded} AI seats)</strong>
                  <span>
                    Clocktower needs 5–15 seats. Add AI villagers so small groups can play immediately!
                  </span>
                </div>
                <div className="botc-stepper">
                  <button
                    type="button"
                    onClick={() => setTvAiFillCount((v) => Math.max(0, v - 1))}
                    aria-label="Decrease AI seats"
                  >
                    −
                  </button>
                  <strong>+{tvAiFillCount}</strong>
                  <button
                    type="button"
                    onClick={() => setTvAiFillCount((v) => Math.min(10, v + 1))}
                    aria-label="Increase AI seats"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="botc-dist-pill-row">
                <span>{totalSeats} Seats Total:</span>
                <strong style={{ color: TEAM_META.townsfolk.color }}>
                  {dist.townsfolk} Townsfolk
                </strong>
                <strong style={{ color: TEAM_META.outsider.color }}>
                  {dist.outsiders} Outsider{dist.outsiders === 1 ? '' : 's'}
                </strong>
                <strong style={{ color: TEAM_META.minion.color }}>
                  {dist.minions} Minion{dist.minions === 1 ? '' : 's'}
                </strong>
                <strong style={{ color: TEAM_META.demon.color }}>{dist.demons} Demon</strong>
                {guestCount > 0 && (
                  <strong style={{ color: TEAM_META.traveller.color }}>
                    + {guestCount} Traveller{guestCount === 1 ? '' : 's'}
                  </strong>
                )}
              </div>
              <TravellerPicker
                scriptId={scriptId}
                value={aiTravellers}
                onChange={setAiTravellers}
                taken={phoneTravellers.filter((c) => !aiTravellers.includes(c))}
              />
            </div>
          </section>

          {/* Right: Live Populating Town Square Roster */}
          <section className="botc-tv-lobby-right">
            <div className="botc-tv-roster-card">
              <div className="botc-tv-roster-head">
                <div>
                  <div className="botc-kicker">LIVE PHONE CONNECTIONS</div>
                  <h2>
                    Gathered in Town Square ({joinedPhones.length} phone
                    {joinedPhones.length === 1 ? '' : 's'})
                  </h2>
                </div>
                <span className="botc-live-badge">{lan.clientsCount} connected</span>
              </div>

              {joinedPhones.length === 0 ? (
                <div className="botc-tv-waiting-box">
                  <Smartphone size={34} />
                  <strong>Waiting for players to scan the QR code…</strong>
                  <p>
                    Open your phone camera and point it at the QR code—or test right now by opening
                    a second browser tab with the Phone Link!
                  </p>
                </div>
              ) : (
                <div className="botc-tv-player-chips">
                  {joinedPhones.map((m) => (
                    <div key={m.clientId} className="botc-tv-player-chip">
                      <img
                        src={
                          m.meta?.isStoryteller
                            ? BOTC_ASSETS.tokens.storyteller
                            : BOTC_ASSETS.tokens.townsfolk
                        }
                        alt=""
                        className="botc-chip-tok"
                      />
                      <div>
                        <strong>{m.name}</strong>
                        <span>
                          {m.meta?.isStoryteller
                            ? 'Storyteller'
                            : m.meta?.travellerId
                            ? `Traveller: ${CHARACTERS[m.meta.travellerId as CharacterId]?.name}`
                            : m.ready
                            ? 'Ready'
                            : 'Entering name…'}
                        </span>
                      </div>
                      {m.ready && <Check size={16} color="#4ade80" />}
                    </div>
                  ))}
                </div>
              )}

              {autoAiNeeded > 0 && (
                <div className="botc-ai-fill-note">
                  <Bot size={15} />
                  <span>
                    {autoAiNeeded} AI villager{autoAiNeeded === 1 ? '' : 's'} will automatically
                    join the circle to make a balanced {totalSeats}-player game.
                  </span>
                </div>
              )}

              <div className="botc-tv-start-bar">
                <button
                  type="button"
                  className="botc-primary-cta"
                  onClick={handleStartTvMatch}
                >
                  <Play size={18} />
                  <span>
                    Ring the Midnight Bell — Start {totalSeats + guestCount}-Player Game
                  </span>
                </button>
              </div>
            </div>
          </section>
        </main>

        {showHelp && (
          <BotcHelpCard onClose={() => setShowHelp(false)} initialTab="jackbox" scriptId={scriptId} />
        )}
      </div>
    );
  }

  // ── ROUTE 3: SETUP LAUNCHER (DEFAULT WHEN OPENING FROM HUB) ──
  if (!state) {
    const soloDist = getDistribution(soloPlayerCount);
    return (
      <div
        className="botc-app botc-setup-shell"
        style={{ backgroundImage: `url(${BOTC_ASSETS.bgTabletop})` }}
      >
        <header className="botc-topbar">
          <div className="botc-topbar-left">
            <img src={BOTC_ASSETS.tokens.demon} alt="" className="botc-brand-tok" />
            <div>
              <div className="botc-brand-title">Blood on the Clocktower</div>
              <div className="botc-brand-sub">3 Scripts · 5–20 Players · TV + Phone & Solo AI</div>
            </div>
          </div>
          <div className="botc-topbar-right">
            <button type="button" className="botc-top-btn" onClick={() => setShowHelp(true)}>
              <BookOpen size={15} /> <span>Script & Rules</span>
            </button>
            <GameMenu theme="burgundy" onBackHome={onBackHome} />
          </div>
        </header>

        <main className="botc-setup-main">
          <div className="botc-setup-hero">
            <img
              src={BOTC_ASSETS.cover}
              alt="Ravenswood Bluff Clocktower under a blood moon"
              className="botc-setup-hero-art"
            />
            <div className="botc-setup-hero-scrim" />
            <div className="botc-setup-hero-copy">
              <div className="botc-kicker">SOCIAL DEDUCTION · JACKBOX TV + PHONE EDITION</div>
              <h1>Blood on the Clocktower</h1>
              <p>
                Project the Ravenswood Bluff Town Square onto a TV or projector while every player
                receives secret roles, midnight visions, detective notes, and live voting hands on
                their own phone—or play solo immediately against cunning AI villagers!
              </p>
            </div>
          </div>

          {lan.error && <div className="botc-setup-error">{lan.error}</div>}

          <ScriptPicker value={scriptId} onChange={setScriptId} />

          <div className="botc-setup-cards">
            {/* CARD 1: JACKBOX TV / PROJECTOR SCREEN */}
            <section className="botc-mode-card is-featured">
              <div className="botc-mode-head">
                <span className="botc-mode-icon">
                  <Tv size={22} />
                </span>
                <div>
                  <div className="botc-kicker">MAIN SCREEN · JACKBOX MODE</div>
                  <h2>Project Board to TV</h2>
                </div>
              </div>
              <p>
                Turn this screen into the shared Town Square board with a scannable QR code & room
                code. Friends join on their phones with zero secret leaks on the big screen.
              </p>
              <div className="botc-setup-field-row">
                <label>
                  <span>Room Code</span>
                  <input
                    type="text"
                    maxLength={8}
                    value={tvRoomCode}
                    onChange={(e) => setTvRoomCode(e.target.value.toUpperCase())}
                  />
                </label>
                <button
                  type="button"
                  className="botc-primary-cta"
                  onClick={handleLaunchTvRoom}
                >
                  <QrCodeIcon size={17} /> Launch TV Room
                </button>
              </div>
            </section>

            {/* CARD 2: JOIN ON PHONE */}
            <section className="botc-mode-card">
              <div className="botc-mode-head">
                <span className="botc-mode-icon">
                  <Smartphone size={22} />
                </span>
                <div>
                  <div className="botc-kicker">PLAYER HANDSET</div>
                  <h2>Join a Room on Phone</h2>
                </div>
              </div>
              <p>
                Already see a Town Square projected on the TV? Enter the 4-letter Room Code and your
                name to open your private Phone Controller.
              </p>
              <form className="botc-phone-join-form" onSubmit={handleJoinPhoneRoom}>
                <input
                  type="text"
                  maxLength={8}
                  placeholder="Room Code (e.g. CROW)"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  required
                />
                <input
                  type="text"
                  maxLength={20}
                  placeholder="Your Name"
                  value={joinNameInput}
                  onChange={(e) => setJoinNameInput(e.target.value)}
                />
                <button type="submit" className="botc-secondary-cta">
                  <Smartphone size={16} /> Join on Phone
                </button>
              </form>
            </section>

            {/* CARD 3: SOLO VS AI TABLETOP */}
            <section className="botc-mode-card">
              <div className="botc-mode-head">
                <span className="botc-mode-icon">
                  <Bot size={22} />
                </span>
                <div>
                  <div className="botc-kicker">SINGLE-SCREEN DESKTOP</div>
                  <h2>Play Solo vs AI Villagers</h2>
                </div>
              </div>
              <p>
                Draw a secret character in Ravenswood Bluff and find the Demon alongside AI
                villagers who share claims, bluff, nominate, and vote on the brass clocktower!
              </p>

              <div className="botc-solo-controls">
                <label className="botc-solo-field">
                  <span>Your Name</span>
                  <input
                    type="text"
                    maxLength={20}
                    value={soloName}
                    onChange={(e) => setSoloName(e.target.value)}
                  />
                </label>
                <label className="botc-solo-field">
                  <span>Players ({soloPlayerCount})</span>
                  <input
                    type="range"
                    min={5}
                    max={12}
                    value={soloPlayerCount}
                    onChange={(e) => setSoloPlayerCount(Number(e.target.value))}
                  />
                </label>
              </div>
              <div className="botc-dist-mini">
                {soloDist.townsfolk} Townsfolk · {soloDist.outsiders} Outsider · {soloDist.minions}{' '}
                Minion · {soloDist.demons} Demon
              </div>
              <details className="botc-sp-more">
                <summary>
                  Travellers
                  {aiTravellers.length + (myTraveller ? 1 : 0) > 0 &&
                    ` (${Math.min(5, aiTravellers.length + (myTraveller ? 1 : 0))})`}
                </summary>
              <div className="botc-sp-travellers">
                <label>
                  <span>Your character</span>
                  <select
                    value={myTraveller}
                    onChange={(e) => setMyTraveller(e.target.value as CharacterId | '')}
                  >
                    <option value="">Secret, from the script</option>
                    <optgroup label="Join as a Traveller">
                      <TravellerOptions scriptId={scriptId} taken={aiTravellers} />
                    </optgroup>
                  </select>
                </label>
                {myTraveller && <p>{CHARACTERS[myTraveller].ability}</p>}
              </div>
              <TravellerPicker
                scriptId={scriptId}
                value={aiTravellers}
                onChange={setAiTravellers}
                taken={myTraveller ? [myTraveller] : []}
              />
              </details>
              <SeedInputRow value={seedText} onChange={setSeedText} />
              <div className="botc-solo-cta-row">
                <button
                  type="button"
                  className="botc-primary-cta"
                  onClick={() => handleStartSolo('solo')}
                >
                  <Play size={16} /> Play Solo ({soloPlayerCount}P)
                </button>
                <button
                  type="button"
                  className="botc-ghost-cta"
                  onClick={() => handleStartSolo('sandbox')}
                  title="Open all roles visible as Storyteller Grimoire"
                >
                  <BookOpen size={15} /> Grimoire Sandbox
                </button>
              </div>
              {isTouch && (
                <div className="botc-touch-hint">
                  Grimoire Sandbox opens every role face-up, with you as the Storyteller.
                </div>
              )}
            </section>
          </div>
        </main>

        {showHelp && <BotcHelpCard onClose={() => setShowHelp(false)} scriptId={scriptId} />}
      </div>
    );
  }

  // ── ROUTE 4: ACTIVE GAMEPLAY (TV MAIN SCREEN OR DESKTOP SOLO / SANDBOX) ──
  const isSandbox = localMode === 'sandbox';
  const localHuman =
    !isTvScreen && !isSandbox
      ? state.players.find((p) => !p.isAI) ?? state.players[0]
      : null;

  const isNight =
    state.phase === 'night_actions' ||
    state.phase === 'night_ravenkeeper' ||
    state.phase === 'night_info';
  const nom = state.nomination;
  const inspectedPlayer = inspectedPlayerId ? getPlayerById(state, inspectedPlayerId) ?? null : null;

  const activeCutscene =
    cutscenesEnabled &&
    state.lastCutscene &&
    state.lastCutscene.id !== dismissedCutsceneId
      ? state.lastCutscene
      : null;

  const myNightReq = localHuman ? getRequiredNightChoice(state, localHuman) : 'none';
  const myPerceivedDef = localHuman ? CHARACTERS[localHuman.perceivedRoleId] : null;
  const myVoteCheck = localHuman
    ? canPlayerVote(state, localHuman)
    : { allowed: false, isGhostVote: false };
  const myCurrentVote = localHuman && nom ? nom.votes[localHuman.id] : undefined;

  // Script engine: one decision at a time, plus its own rules for who may nominate whom.
  const script = state.v2;
  const myPrompt = script?.prompt && localHuman && script.prompt.to === localHuman.id ? script.prompt : null;
  const canNominate = localHuman
    ? script
      ? !nominationBlock(state, localHuman)
      : localHuman.alive && !localHuman.nominatedToday && !state.executionOccurredToday
    : false;
  const canBeNominated = (p: PlayerState) => (script ? !nomineeBlock(state, p) : !p.wasNominatedToday);
  const endBlock = script && state.phase === 'day_discussion' ? endDayBlock(state) : null;
  const scriptHotkeys =
    !activeCutscene && !showHelp && !showHotkeys && !showChronicle && !showQrModal && !inspectedPlayer;
  const mySetupHidden = Boolean(script && !script.ready);
  const publicWait = script?.prompt?.public
    ? `Waiting for ${getPlayerById(state, script.prompt.to)?.name}: ${script.prompt.title}`
    : null;

  const handleBoardPlayerClick = (target: PlayerState) => {
    if (myPrompt?.players) {
      setSelectedTargets((prev) => togglePick(myPrompt, prev, target.id));
      return;
    }

    if (localHuman && (state.phase === 'night_actions' || state.phase === 'night_ravenkeeper') && !localHuman.nightReady && myNightReq !== 'none') {
      if (myNightReq === 'single_other' && target.id === localHuman.id) return;
      if (myNightReq === 'single' || myNightReq === 'single_other') {
        setSelectedTargets([target.id]);
      } else if (myNightReq === 'pair') {
        setSelectedTargets((prev) => {
          if (prev.includes(target.id)) return prev.filter((id) => id !== target.id);
          if (prev.length >= 2) return [prev[1], target.id];
          return [...prev, target.id];
        });
      }
      return;
    }

    if (localHuman && state.phase === 'day_discussion' && actionMode === 'nominate') {
      if (canBeNominated(target)) {
        mutateGame((s) => openNomination(s, localHuman.id, target.id));
        setActionMode('inspect');
      }
      return;
    }

    if (localHuman && state.phase === 'day_discussion' && actionMode === 'slayer') {
      if (target.alive && target.id !== localHuman.id) {
        mutateGame((s) => declareSlayerShot(s, localHuman.id, target.id));
        setActionMode('inspect');
      }
      return;
    }

    setInspectedPlayerId(target.id);
  };

  const canSubmitLocalNight =
    myNightReq === 'none' ||
    ((myNightReq === 'single' || myNightReq === 'single_other') && selectedTargets.length === 1) ||
    (myNightReq === 'pair' && selectedTargets.length === 2);

  const visibleLogs = state.log.filter((entry) => isSandbox || state.phase === 'game_over' || entry.public);

  const cutsceneSubject = activeCutscene?.subjectPlayerId
    ? getPlayerById(state, activeCutscene.subjectPlayerId)
    : null;
  const cutsceneSecondary = activeCutscene?.secondaryPlayerId
    ? getPlayerById(state, activeCutscene.secondaryPlayerId)
    : null;

  return (
    <div
      className={`botc-app botc-play-shell${isTvScreen ? ' is-tv-screen' : ''}${
        isNight ? ' is-night-theme' : ' is-day-theme'
      }`}
      style={{ backgroundImage: `url(${BOTC_ASSETS.bgTabletop})` }}
    >
      {/* Slim Single-Row Sticky Flow Bar */}
      <header className="botc-topbar">
        <div className="botc-topbar-left">
          <img
            src={isNight ? BOTC_ASSETS.tokens.demon : BOTC_ASSETS.tokens.townsfolk}
            alt=""
            className="botc-brand-tok"
          />
          <div className="botc-phase-strip">
            <span className="botc-phase-pill">
              {isNight ? <Moon size={13} /> : <Sun size={13} />}
              {state.phase === 'game_over'
                ? 'Game Over'
                : isNight
                ? `Night ${state.day}`
                : `Day ${state.day}`}
            </span>
            <span className="botc-phase-banner-text">{state.dawnAnnouncement}</span>
          </div>
        </div>

        <div className="botc-topbar-right">
          {lan.roomId && (
            <button
              type="button"
              className="botc-top-btn is-gold"
              onClick={() => setShowQrModal(true)}
              title="Show Phone Join QR Code (Q)"
            >
              <QrCodeIcon size={15} />
              <span>Room {lan.roomId} · QR</span>
            </button>
          )}
          {isTvScreen && (
            <button
              type="button"
              className="botc-top-btn"
              onClick={toggleFullscreen}
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
          )}
          <button
            type="button"
            className="botc-top-btn"
            onClick={() => setShowChronicle((v) => !v)}
            title="Town Chronicle (L)"
          >
            <ScrollText size={15} />
            <span>Chronicle</span>
            <span className="botc-count-badge">{visibleLogs.length}</span>
          </button>
          <GameMenu
            theme="burgundy"
            seed={state.seed}
            lan={
              lan.roomId
                ? {
                    roomId: lan.roomId,
                    connected: lan.connected,
                    clientsCount: lan.clientsCount,
                    url: buildJackboxJoinUrl({ gameType: GAME_ID, roomId: lan.roomId }),
                  }
                : null
            }
            actions={[
              {
                id: 'cutscenes',
                label: 'Dramatic Cutscenes',
                icon: <Sparkles size={15} />,
                badge: cutscenesEnabled ? 'ON' : 'OFF',
                keepOpen: true,
                onClick: toggleCutscenes,
              },
              ...(lan.roomId
                ? [
                    {
                      id: 'qr',
                      label: isTouch ? 'Phone Join QR Code' : 'Phone Join QR Code (Q)',
                      icon: <QrCodeIcon size={15} />,
                      onClick: () => setShowQrModal(true),
                    },
                  ]
                : []),
              {
                id: 'script',
                label: isTouch ? 'Script & Rules' : 'Script & Rules (G)',
                icon: <BookOpen size={15} />,
                onClick: () => setShowHelp(true),
              },
              // A touch handset has no keyboard, so the hotkey sheet is left out of its menu.
              ...(isTouch
                ? []
                : [
                    {
                      id: 'hotkeys',
                      label: 'Keyboard Hotkeys (?)',
                      icon: <Keyboard size={15} />,
                      onClick: () => setShowHotkeys(true),
                    },
                  ]),
            ]}
            onNewGame={handleResetToSetup}
            newGameLabel={lan.roomId ? 'Leave Room' : 'New Match'}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      {/* A handset that opened the TV board gets a thumb-reach way back to its private controller.
          Rendered before <main> so the stylesheet can make room for it; CSS pins it to the bottom. */}
      {isTouch && isTvScreen && lan.controlledPlayerId !== '__screen__' && (
        <div className="botc-phone-return-bar">
          <button
            type="button"
            className="botc-secondary-cta"
            onClick={() => {
              setViewMode('phone');
              setViewModeParam('phone');
            }}
          >
            <Smartphone size={16} /> Back to My Phone Controller
          </button>
        </div>
      )}

      {/* Main Single-Viewport Tabletop Grid */}
      <main className={`botc-tabletop-grid${isTvScreen ? ' is-tv-layout' : ''}`}>
        {/* CENTER STAGE: Circular Ravenswood Bluff Physical Board */}
        <section className="botc-board-column">
          <TownSquareBoard
            state={state}
            revealGrimoire={isSandbox}
            viewerPlayerId={localHuman?.id ?? null}
            selectedTargetIds={selectedTargets}
            onSelectPlayer={handleBoardPlayerClick}
            tvMode={isTvScreen}
          />

          {/* Bottom Host / Action Ribbon directly under the Board */}
          <div className="botc-board-ribbon">
            {state.phase === 'game_over' ? (
              <div className="botc-ribbon-inner">
                <strong>
                  {state.winner === 'good' ? 'Good Wins!' : 'Evil Wins!'} {state.winReason}
                </strong>
                <button type="button" className="botc-primary-cta" onClick={handleResetToSetup}>
                  Play Again
                </button>
              </div>
            ) : isTvScreen ? (
              <div className="botc-ribbon-inner">
                {script && state.phase === 'night_actions' && (
                  <>
                    <span>Night {state.day}. The app asks each player in turn, in secret.</span>
                    <button
                      type="button"
                      className="botc-ghost-cta"
                      disabled={!script.prompt}
                      onClick={() =>
                        mutateGame((s) => (s.v2?.prompt?.id === script.prompt?.id ? skipPrompt(s) : s))
                      }
                    >
                      Skip a stuck player
                    </button>
                  </>
                )}
                {!script && state.phase === 'night_actions' && (
                  <>
                    <span>
                      Phones submitting secret night choices (
                      {state.players.filter((p) => p.nightReady).length}/{state.players.length}{' '}
                      ready)
                    </span>
                    <button
                      type="button"
                      className="botc-secondary-cta"
                      onClick={() => mutateGame((s) => resolveNightActions(s))}
                    >
                      Force Resolve Night
                    </button>
                  </>
                )}
                {state.phase === 'night_ravenkeeper' && (
                  <span>The Ravenkeeper is making a dying vision choice on their phone…</span>
                )}
                {state.phase === 'night_info' && (
                  <>
                    <span>
                      Night whispers delivered to phones (
                      {state.players.filter((p) => p.nightReady).length}/{state.players.length}{' '}
                      ready)
                    </span>
                    <button
                      type="button"
                      className="botc-primary-cta"
                      onClick={() => mutateGame((s) => advanceToDawn(s))}
                    >
                      <Sun size={16} /> Ring Bell: Dawn Breaks
                    </button>
                  </>
                )}
                {state.phase === 'day_voting' && nom && (
                  <>
                    <span>
                      <strong>{getPlayerById(state, nom.nomineeId)?.name}</strong>{' '}
                      {nom.exile ? 'may be exiled.' : 'is on trial!'} Tap <strong>Raise Hand</strong> on
                      your phone to vote.
                    </span>
                    <button
                      type="button"
                      className="botc-primary-cta"
                      onClick={() => mutateGame((s) => tallyNominationVote(s))}
                    >
                      <Gavel size={16} /> Tally Clocktower Votes
                    </button>
                  </>
                )}
                {state.phase === 'day_discussion' && (
                  <>
                    <span>
                      {publicWait ??
                        (script?.prompt
                          ? 'Waiting for a decision.'
                          : endBlock) ??
                        (state.onTheBlock
                        ? `${getPlayerById(state, state.onTheBlock.playerId)?.name} is ON THE BLOCK (${state.onTheBlock.votes} votes).`
                        : 'Open discussion — nominate suspects from your phones!')}
                    </span>
                    {script?.prompt ? (
                      <button
                        type="button"
                        className="botc-ghost-cta"
                        onClick={() =>
                          mutateGame((s) => (s.v2?.prompt?.id === script.prompt?.id ? skipPrompt(s) : s))
                        }
                      >
                        Skip a stuck player
                      </button>
                    ) : (
                      script &&
                      state.players.some((p) => p.isAI) && (
                        <button
                          type="button"
                          className="botc-secondary-cta"
                          onClick={() => mutateGame((s) => runScriptAiMove(s))}
                        >
                          <Bot size={15} /> Let an AI Act
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      className="botc-danger-cta"
                      disabled={Boolean(endBlock)}
                      onClick={() => mutateGame((s) => endDayToNight(s))}
                    >
                      <Moon size={16} /> End Day → Dusk
                    </button>
                  </>
                )}
              </div>
            ) : (
              /* Solo / Sandbox Ribbon */
              <div className="botc-ribbon-inner">
                {state.phase === 'night_actions' && (
                  <>
                    <span>
                      {script
                        ? isSandbox
                          ? 'Run the night from the Grimoire.'
                          : myPrompt
                          ? `Your turn: ${myPrompt.title}.`
                          : 'The town sleeps.'
                        : localHuman && !localHuman.nightReady && myNightReq !== 'none'
                        ? `${pressVerb} ${myNightReq === 'pair' ? '2 villagers' : '1 villager'} on the board for ${myPerceivedDef?.name}.`
                        : 'Resolve midnight actions.'}
                    </span>
                    {isSandbox && !script && (
                      <button
                        type="button"
                        className="botc-primary-cta"
                        onClick={() => mutateGame((s) => resolveNightActions(runAiNightStep(s)))}
                      >
                        Resolve Night Actions
                      </button>
                    )}
                  </>
                )}
                {state.phase === 'night_info' && (
                  <>
                    <span>
                      Review your private Night {state.day} vision {isPhone ? 'below' : 'on the right'}.
                    </span>
                    <button
                      type="button"
                      className="botc-primary-cta"
                      onClick={() => mutateGame((s) => advanceToDawn(s))}
                    >
                      <Sun size={16} /> Dawn Breaks
                    </button>
                  </>
                )}
                {state.phase === 'day_voting' && nom && (
                  <>
                    <span>
                      {nom.exile ? 'Exile' : 'Vote on'}{' '}
                      <strong>{getPlayerById(state, nom.nomineeId)?.name}</strong> ({shownVotes(state)}/
                      {nom.votesRequired} needed)
                    </span>
                    <button
                      type="button"
                      className="botc-primary-cta"
                      onClick={() => mutateGame((s) => tallyNominationVote(s))}
                    >
                      <Gavel size={15} /> Tally Votes
                    </button>
                  </>
                )}
                {state.phase === 'day_discussion' && (
                  <>
                    <span>
                      {script && (script.prompt || endBlock)
                        ? publicWait ?? (script.prompt ? 'Waiting for a decision.' : endBlock)
                        : actionMode === 'nominate'
                        ? `${pressVerb} a villager around the Town Square to nominate them!`
                        : actionMode === 'slayer'
                        ? `${pressVerb} a living villager to fire your public Slayer shot!`
                        : state.onTheBlock
                        ? `${getPlayerById(state, state.onTheBlock.playerId)?.name} is ON THE BLOCK (${state.onTheBlock.votes} votes).`
                        : `${pressVerb} any villager to inspect, or nominate / let the town act.`}
                    </span>
                    <div className="botc-ribbon-btns">
                      {(!isSandbox || script) && (
                        <button
                          type="button"
                          className="botc-secondary-cta"
                          disabled={Boolean(script?.prompt)}
                          onClick={() =>
                            mutateGame((s) => (isSandbox ? runScriptAiMove(s) : runAiDayTurn(s)))
                          }
                        >
                          <Bot size={15} /> Let Town Act
                        </button>
                      )}
                      <button
                        type="button"
                        className="botc-danger-cta"
                        disabled={Boolean(endBlock)}
                        onClick={() => mutateGame((s) => endDayToNight(s))}
                      >
                        <Moon size={15} /> End Day → Dusk
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: TV Public Town Feed OR Solo Player Secret Role & Action Dock */}
        <aside className="botc-side-column">
          {/* Solo Player Secret Role + Live Night/Day Controls */}
          {localHuman && myPerceivedDef && !mySetupHidden && (
            <div className="botc-panel-card botc-my-role-panel">
              <div className="botc-panel-head">
                <span className="botc-kicker">YOUR SECRET CHARACTER</span>
                <button
                  type="button"
                  className="botc-mini-toggle"
                  onClick={() => setRoleRevealed((v) => !v)}
                >
                  {roleRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                  <span>{roleRevealed ? 'Hide' : 'Peek'}</span>
                </button>
              </div>

              {script && (
                <ScriptPlayerPanel
                  state={state}
                  me={localHuman}
                  mutate={mutateGame}
                  picked={selectedTargets}
                  onPicked={setSelectedTargets}
                  hotkeys={scriptHotkeys}
                />
              )}

              {roleRevealed ? (
                <div className="botc-role-summary">
                  <img
                    src={getTeamTokenAsset(
                      state.phase === 'game_over'
                        ? CHARACTERS[localHuman.roleId].team
                        : myPerceivedDef.team
                    )}
                    alt={myPerceivedDef.name}
                    className="botc-panel-tok"
                  />
                  <div>
                    <div
                      className="botc-team-badge"
                      style={{
                        color: TEAM_META[myPerceivedDef.team].color,
                        background: TEAM_META[myPerceivedDef.team].bg,
                        borderColor: TEAM_META[myPerceivedDef.team].border,
                      }}
                    >
                      {TEAM_META[myPerceivedDef.team].label} ·{' '}
                      {cardAlignment(state, localHuman) === 'good' ? 'Good' : 'Evil'}
                    </div>
                    <h3>{myPerceivedDef.name}</h3>
                    <p>{myPerceivedDef.ability}</p>
                    {selfNote(state, localHuman) && <p>{selfNote(state, localHuman)}</p>}
                  </div>
                </div>
              ) : (
                <div className="botc-hidden-bar">
                  Role hidden — {isTouch ? 'tap' : 'click'} Peek to reveal.
                </div>
              )}

              {/* Solo Night Action CTA */}
              {!script &&
                (state.phase === 'night_actions' || state.phase === 'night_ravenkeeper') &&
                !localHuman.nightReady && (
                  <div className="botc-dock-action-box">
                    {myNightReq !== 'none' ? (
                      <>
                        <div className="botc-dock-prompt">
                          Selected:{' '}
                          <strong>
                            {selectedTargets
                              .map((id) => getPlayerById(state, id)?.name)
                              .filter(Boolean)
                              .join(' & ') || `${pressVerb} target on board`}
                          </strong>
                        </div>
                        <button
                          type="button"
                          className="botc-primary-cta is-full"
                          disabled={!canSubmitLocalNight}
                          onClick={() =>
                            mutateGame((s) => submitNightAction(s, localHuman.id, selectedTargets), canReplayNight)
                          }
                        >
                          <Sparkles size={15} /> Confirm Night Choice
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="botc-primary-cta is-full"
                        onClick={() => mutateGame((s) => submitNightAction(s, localHuman.id, []), canReplayNight)}
                      >
                        <Moon size={15} /> Sleep Through Night {state.day}
                      </button>
                    )}
                  </div>
                )}

              {/* Solo Live Voting Buttons */}
              {state.phase === 'day_voting' && nom && (
                <div className="botc-dock-action-box">
                  <div className="botc-dock-prompt">
                    Cast your hand on{' '}
                    <strong>{getPlayerById(state, nom.nomineeId)?.name}</strong>:
                  </div>
                  {!myVoteCheck.allowed && (
                    <div className="botc-mini-warn">{myVoteCheck.reason}</div>
                  )}
                  <div className="botc-solo-vote-row">
                    <button
                      type="button"
                      disabled={!myVoteCheck.allowed}
                      className={`botc-vote-chip is-yes${myCurrentVote === 'yes' ? ' is-active' : ''}`}
                      onClick={() => mutateGame((s) => castVote(s, localHuman.id, 'yes'), canReplayVote)}
                    >
                      <Hand size={15} /> Raise Hand (YES)
                    </button>
                    <button
                      type="button"
                      className={`botc-vote-chip is-no${myCurrentVote === 'no' ? ' is-active' : ''}`}
                      onClick={() => mutateGame((s) => castVote(s, localHuman.id, 'no'), canReplayVote)}
                    >
                      Pass (NO)
                    </button>
                  </div>
                </div>
              )}

              {/* Solo Day Actions (Nominate / Slayer / Public Claim) */}
              {state.phase === 'day_discussion' && (localHuman.alive || script) && (
                <div className="botc-dock-action-box">
                  <div className="botc-solo-day-btns">
                    <button
                      type="button"
                      disabled={!canNominate}
                      title={script ? nominationBlock(state, localHuman) ?? undefined : undefined}
                      className={`botc-mini-action-btn${actionMode === 'nominate' ? ' is-active' : ''}`}
                      onClick={() =>
                        setActionMode((m) => (m === 'nominate' ? 'inspect' : 'nominate'))
                      }
                    >
                      <Gavel size={14} />{' '}
                      {actionMode === 'nominate' ? 'Cancel Nominate' : 'Nominate'}
                    </button>
                    {!script && (
                    <button
                      type="button"
                      disabled={localHuman.slayerAbilityUsed}
                      className={`botc-mini-action-btn${actionMode === 'slayer' ? ' is-active' : ''}`}
                      onClick={() =>
                        setActionMode((m) => (m === 'slayer' ? 'inspect' : 'slayer'))
                      }
                    >
                      <Crosshair size={14} />{' '}
                      {actionMode === 'slayer' ? 'Cancel Slayer' : 'Slayer Shot'}
                    </button>
                    )}
                  </div>
                  <div className="botc-claim-inline">
                    <select
                      aria-label="Claim a character"
                      value={claimRole}
                      onChange={(e) => setClaimRole(e.target.value as CharacterId | '')}
                    >
                      <option value="">Claim role…</option>
                      {SCRIPTS[state.scriptId].characters.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Say something to town…"
                      value={speechDraft}
                      onChange={(e) => setSpeechDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className="botc-send-btn"
                      aria-label="Send public claim"
                      onClick={() => {
                        const txt =
                          speechDraft.trim() ||
                          (claimRole ? `I am claiming ${CHARACTERS[claimRole].name}.` : '');
                        if (!txt) return;
                        mutateGame(
                          (s) => postPublicSpeech(s, localHuman.id, txt, claimRole || undefined),
                          canReplaySpeech
                        );
                        setSpeechDraft('');
                      }}
                    >
                      <Send size={14} />
                    </button>
                  </div>
                </div>
              )}

              {/* Private Night Visions */}
              {localHuman.nightInbox.length > 0 && (
                <div className="botc-visions-scroll">
                  <div className="botc-kicker" style={{ marginBottom: 6 }}>
                    YOUR NIGHT VISIONS
                  </div>
                  {[...localHuman.nightInbox].reverse().map((m) => (
                    <div
                      key={m.id}
                      className={`botc-vision-item${m.isEvilTeamInfo ? ' is-evil' : ''}`}
                    >
                      <strong>{m.title}</strong>
                      <p>{m.body}</p>
                      {m.detail && <div className="botc-vision-detail">{m.detail}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Storyteller Sandbox Full Grimoire Panel */}
          {isSandbox && (
            <div className="botc-panel-card botc-sandbox-panel">
              <div className="botc-panel-head">
                <span className="botc-kicker">STORYTELLER GRIMOIRE</span>
                <span className="botc-count-badge">Bluffs: {state.demonBluffs.map((b) => CHARACTERS[b].name).join(', ')}</span>
              </div>
              {script && <ScriptGrimoire state={state} mutate={mutateGame} hotkeys={scriptHotkeys} />}
              {!script && (
              <div className="botc-sandbox-list">
                {state.players.map((p) => {
                  const def = CHARACTERS[p.roleId];
                  return (
                    <div key={p.id} className="botc-sandbox-row">
                      <div>
                        <strong>{p.name}</strong>{' '}
                        <span style={{ color: TEAM_META[def.team].color }}>{def.name}</span>
                        {p.isDrunk && <small> (Drunk)</small>}
                        {p.isPoisoned && <small> ☠</small>}
                      </div>
                      <div className="botc-sandbox-btns">
                        <button
                          type="button"
                          onClick={() => mutateGame((s) => storytellerToggleStatus(s, p.id, 'alive'))}
                        >
                          {p.alive ? 'Kill' : 'Revive'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            mutateGame((s) => storytellerToggleStatus(s, p.id, 'isPoisoned'))
                          }
                        >
                          {p.isPoisoned ? 'Cure' : 'Poison'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          )}

          {/* Town Square Public Claims & Discussion Feed (Visible on TV & Solo!) */}
          <div className="botc-panel-card botc-feed-panel">
            <div className="botc-panel-head">
              <span className="botc-kicker">
                <Users size={12} /> TOWN SQUARE CLAIMS & WHISPERS
              </span>
              <span className="botc-alive-stat">
                {state.players.filter((p) => displayAlive(state, p)).length}/{state.players.length} Alive
              </span>
            </div>

            {state.speeches.length === 0 ? (
              <div className="botc-empty-feed">
                {isTvScreen
                  ? 'Discuss openly in the room—or post public role claims from your phones to pin them on the Town Square!'
                  : 'No public claims yet. Wait for Dawn or share your claim above.'}
              </div>
            ) : (
              <div className="botc-feed-list">
                {[...state.speeches].reverse().slice(0, 14).map((sp) => (
                  <div key={sp.id} className="botc-feed-item">
                    <div className="botc-feed-item-head">
                      <strong>{sp.playerName}</strong>
                      {sp.claimedRoleId && (
                        <span className="botc-feed-claim">
                          {CHARACTERS[sp.claimedRoleId].name}
                        </span>
                      )}
                      <small>Day {sp.day}</small>
                    </div>
                    <p>{sp.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* Seat Inspector Pop-up */}
      {inspectedPlayer && (
        <div
          className="botc-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect ${inspectedPlayer.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectedPlayerId(null);
          }}
        >
          <div className="botc-inspect-modal">
            <div className="botc-help-head">
              <div>
                <div className="botc-kicker">SEAT #{inspectedPlayer.seatIndex + 1}</div>
                <h2>{inspectedPlayer.name}</h2>
              </div>
              <button
                type="button"
                className="botc-icon-close"
                onClick={() => setInspectedPlayerId(null)}
                aria-label="Close villager inspector"
              >
                <X size={17} />
              </button>
            </div>
            <div className="botc-inspect-body">
              <div className="botc-inspect-pills">
                <span className={`botc-status-chip${displayAlive(state, inspectedPlayer) ? ' is-alive' : ' is-dead'}`}>
                  {displayAlive(state, inspectedPlayer) ? 'Alive' : 'Shrouded (Dead)'}
                </span>
                {!displayAlive(state, inspectedPlayer) && (
                  <span className="botc-status-chip">
                    {inspectedPlayer.hasGhostVote ? 'Ghost Vote Remaining' : 'Ghost Vote Spent'}
                  </span>
                )}
                {inspectedPlayer.publicClaim && !isTraveller(inspectedPlayer) && (
                  <span className="botc-status-chip">
                    Claimed: {CHARACTERS[inspectedPlayer.publicClaim].name}
                  </span>
                )}
              </div>

              {(isSandbox || state.phase === 'game_over' || isTraveller(inspectedPlayer)) && (
                <div className="botc-inspect-true-role">
                  <img
                    src={getTeamTokenAsset(CHARACTERS[inspectedPlayer.roleId].team)}
                    alt=""
                    className="botc-panel-tok"
                  />
                  <div>
                    <strong>{CHARACTERS[inspectedPlayer.roleId].name}</strong>
                    <p>{CHARACTERS[inspectedPlayer.roleId].ability}</p>
                  </div>
                </div>
              )}

              {localHuman && script && state.phase === 'day_discussion' && !exileBlock(state, inspectedPlayer) && (
                <div className="botc-inspect-actions">
                  <button
                    type="button"
                    className="botc-danger-cta"
                    onClick={() => {
                      mutateGame((s) => callExile(s, localHuman.id, inspectedPlayer.id));
                      setInspectedPlayerId(null);
                    }}
                  >
                    Call for Exile
                  </button>
                </div>
              )}

              {localHuman &&
                (localHuman.alive || canNominate) &&
                state.phase === 'day_discussion' &&
                (!state.executionOccurredToday || canNominate) && (
                  <div className="botc-inspect-actions">
                    {canNominate && canBeNominated(inspectedPlayer) && (
                      <button
                        type="button"
                        className="botc-danger-cta"
                        onClick={() => {
                          mutateGame((s) => openNomination(s, localHuman.id, inspectedPlayer.id));
                          setInspectedPlayerId(null);
                        }}
                      >
                        <Gavel size={15} /> Nominate {inspectedPlayer.name}
                      </button>
                    )}
                    {!script &&
                      !localHuman.slayerAbilityUsed &&
                      inspectedPlayer.alive &&
                      inspectedPlayer.id !== localHuman.id && (
                        <button
                          type="button"
                          className="botc-secondary-cta"
                          onClick={() => {
                            mutateGame((s) =>
                              declareSlayerShot(s, localHuman.id, inspectedPlayer.id)
                            );
                            setInspectedPlayerId(null);
                          }}
                        >
                          <Crosshair size={15} /> Slayer Shot
                        </button>
                      )}
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Mid-Game Phone Join QR Code Modal */}
      {showQrModal && lan.roomId && (
        <div
          className="botc-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Join Room on Phone QR Code"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowQrModal(false);
          }}
        >
          <div className="botc-qr-modal">
            <div className="botc-help-head">
              <div>
                <div className="botc-kicker">RECONNECT OR JOIN ON PHONE</div>
                <h2>Room {lan.roomId}</h2>
              </div>
              <button
                type="button"
                className="botc-icon-close"
                onClick={() => setShowQrModal(false)}
                aria-label="Close QR modal"
              >
                <X size={17} />
              </button>
            </div>
            <JackboxJoinCard
              gameType={GAME_ID}
              roomId={lan.roomId}
              view="phone"
              qrSize={220}
              title="Scan to Reclaim Your Seat on Phone"
              subtitle="If someone’s phone went to sleep or refreshed, scan this code and tap your name to jump straight back in."
            />
          </div>
        </div>
      )}

      {/* Chronicle Slide-over Drawer */}
      {showChronicle && (
        <div
          className="botc-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Ravenswood Bluff Chronicle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowChronicle(false);
          }}
        >
          <div className="botc-drawer">
            <div className="botc-help-head">
              <div>
                <div className="botc-kicker">PUBLIC CHRONICLE</div>
                <h2>Ravenswood Bluff Log</h2>
              </div>
              <button
                type="button"
                className="botc-icon-close"
                onClick={() => setShowChronicle(false)}
                aria-label="Close Chronicle drawer"
              >
                <X size={17} />
              </button>
            </div>
            <div className="botc-log-list">
              {[...visibleLogs].reverse().map((entry) => (
                <div key={entry.id} className="botc-log-row">
                  <span className="botc-log-day">Day {entry.day}</span>
                  <p>{entry.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dramatic Cutscene Modal (shared Hub CombatCutsceneModal with Peek Board P) */}
      {activeCutscene && (
        <CombatCutsceneModal
          kicker={activeCutscene.kicker}
          title={activeCutscene.title}
          subtitle={activeCutscene.subtitle}
          accentColor={
            activeCutscene.tone === 'good'
              ? '#38bdf8'
              : activeCutscene.tone === 'evil'
              ? '#ef4444'
              : '#eab308'
          }
          peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => setDismissedCutsceneId(activeCutscene.id)}
          continueLabel="Continue"
          leftSide={
            cutsceneSubject
              ? {
                  roleLabel:
                    activeCutscene.kind === 'slayer_hit' || activeCutscene.kind === 'slayer_miss'
                      ? 'SLAYER'
                      : 'VILLAGER',
                  name: cutsceneSubject.name,
                  sublabel: cutsceneSubject.alive ? 'Living Villager' : 'Fallen Villager',
                  imageUrl: cutsceneSubject.alive
                    ? BOTC_ASSETS.tokens.townsfolk
                    : BOTC_ASSETS.tokens.shroud,
                  accentColor: activeCutscene.tone === 'good' ? '#38bdf8' : '#ef4444',
                }
              : undefined
          }
          rightSide={
            cutsceneSecondary
              ? {
                  roleLabel:
                    activeCutscene.kind === 'virgin_trigger' ? 'THE VIRGIN' : 'TARGET',
                  name: cutsceneSecondary.name,
                  sublabel: cutsceneSecondary.alive ? 'Survived' : 'Struck Down',
                  imageUrl: cutsceneSecondary.alive
                    ? BOTC_ASSETS.tokens.townsfolk
                    : BOTC_ASSETS.tokens.demon,
                  accentColor: '#eab308',
                }
              : undefined
          }
          centerBadge={
            cutsceneSubject && cutsceneSecondary
              ? {
                  primary:
                    activeCutscene.kind === 'slayer_hit'
                      ? 'SLAYER HIT!'
                      : activeCutscene.kind === 'day_death'
                      ? 'SHOT'
                      : activeCutscene.kind === 'virgin_trigger'
                      ? 'VIRGIN TRIGGER'
                      : 'NO EFFECT',
                  tone: activeCutscene.tone === 'good' ? 'info' : 'danger',
                }
              : undefined
          }
        >
          {(!cutsceneSubject || !cutsceneSecondary) && (
            <div className="botc-cutscene-crest-wrap">
              <img
                src={
                  activeCutscene.kind === 'dawn_peaceful'
                    ? BOTC_ASSETS.tokens.townsfolk
                    : activeCutscene.kind === 'execution'
                    ? BOTC_ASSETS.tokens.gallows
                    : activeCutscene.kind === 'victory'
                    ? state.winner === 'good'
                      ? BOTC_ASSETS.tokens.townsfolk
                      : BOTC_ASSETS.tokens.demon
                    : BOTC_ASSETS.tokens.shroud
                }
                alt=""
                className="botc-cutscene-crest"
              />
            </div>
          )}
        </CombatCutsceneModal>
      )}

      {showHelp && <BotcHelpCard onClose={() => setShowHelp(false)} scriptId={state.scriptId} />}
      {showHotkeys && (
        <HotkeysGuideModal
          title="Blood on the Clocktower Controls"
          subtitle="Keyboard shortcuts for the Town Square and TV projection mode."
          accentColor="#ef4444"
          shortcuts={HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}
    </div>
  );
};
