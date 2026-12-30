import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Film, Keyboard, Lightbulb, ScrollText, UserX, Volume2, VolumeX, X } from 'lucide-react';
import { HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { GameMenu, type GameMenuAction } from '../../hub/GameMenu';
import { JackboxJoinCard } from '../../hub/JackboxJoinCard';
import { aiRunnerDelay } from '../../hub/aiRunnerDelay';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import type { LobbyMember } from '../../hub/lanSync';
import { buzz, HelpButton, savedPlayerName, TurnCall, TurnContext, useBackToTurn, useFirstTimeTips, useScreenAwake } from '../../hub/partyCoach';
import { LeaveDialog, MissingDialog, PartyDialog } from '../../hub/PartyDialog';
import { AnimalPicker, animalsOf, PartyLobby, PartySetup, SeatClaim, statusOf, useOwnAnimal, withoutGhosts } from '../../hub/partyLobby';
import { usePartySound } from '../../hub/partySound';
import { hasNewcomer, PlayAgain, useRematchVote } from '../../hub/PlayAgain';
import { resolveGameSeed } from '../../hub/random';
import { TvLobby, useTvHotkeys, useTvView } from '../../hub/tvRoom';
import type { GameAppProps } from '../../hub/types';
import { useAwaySeats, useSlowStep } from '../../hub/useAwaySeats';
import { useLanRoom } from '../../hub/useLanRoom';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone } from '../../hub/useViewport';
import { asleepText, goneText } from '../../hub/words';
import { hurryRitual, runSingleAiStep, standIn, takeBack } from './ai';
import { FTK_ASSETS } from './assets';
import { GESTURES, type Considered, type Said } from './CrewBoard';
import { CrewTable } from './CrewTable';
import type { Move } from './CrewActions';
import { CREW_AVATARS, DEFAULT_AI_NAMES, MAX_PLAYERS, MIN_PLAYERS } from './data';
import { createFeedTheKrakenGame, getActiveActors, getPlayer, setBrisk, wantAgain } from './engine';
import { FeedTheKrakenHelpCard } from './FeedTheKrakenHelpCard';
import { HOW_TO_PLAY } from './howto';
import { journeyFor, KrakenOptions, readSettings, type KrakenSettings } from './KrakenLobby';
import { KrakenTv, type EndPage } from './KrakenTv';
import { isHush, nowFor } from './now';
import { animalOf } from './pieces';
import { useLetters } from './Secrets';
import { bagOrder, isScene, listNames, planScene, tapsOf, totalGuns, useStory } from './story';
import { StoryScene } from './StoryScenes';
import type { FeedTheKrakenState, GamePhase, MapNode, SetupPlayerInput, StoryEvent } from './types';
import './FeedTheKraken.css';

const GAME_ID = 'feed-the-kraken' as const;
const NAME = 'Feed the Kraken';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1–9'], label: 'Choose a name, a card or a color' },
  { keys: ['Enter'], label: 'Confirm. At the wheel: hold it down' },
  { keys: ['P'], label: 'Peek at the board during a scene' },
  { keys: ['+', '-', '0'], label: 'Make the chart bigger, smaller, or normal' },
  { keys: ['G'], label: 'How to play' },
  { keys: ['L'], label: 'What has happened so far' },
  { keys: ['M'], label: 'Sound on or off' },
  { keys: ['Q'], label: 'Join code' },
  { keys: ['F'], label: 'Full screen (TV)' },
  { keys: ['?'], label: 'Show or hide this list' },
  { keys: ['Esc'], label: 'Close what is open' },
];

/** Computer players take their time, so everyone can see what they do, and talk about it. */
function botWait(phase: GamePhase, phones: boolean, round: number): number {
  if (phase === 'mutiny') return 1400;
  if (phase === 'appoint_team') return !phones ? 4200 : round === 1 ? 13_000 : 9000;
  if (phase === 'nav_navigator') return 4600;
  // Sooner than most people have read their task: a ritual that goes on after the last tap would say that the leader is a computer.
  if (phase.startsWith('ritual_')) return phones ? 4800 : 2600;
  return 3600;
}

/** The winners stay up this long before the TV shows what really happened. */
const WINNERS_MS = 9000;
const FACE_MS = 3200;

const NOBODY: readonly LobbyMember[] = [];

/** A choice still counts if somebody else's bet or guess has come in first. */
const sameStep = (before: FeedTheKrakenState, now: FeedTheKrakenState) => now.phase === before.phase && now.round === before.round;

type Overlay = 'help' | 'keys' | 'log' | 'join' | 'leave' | 'missing';

export const FeedTheKrakenApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const isPhone = useIsPhone();
  const tvView = useTvView(GAME_ID, isPhone);
  const [state, setState] = useState<FeedTheKrakenState | null>(null);
  const [hears, setHears] = useState(false);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [inspected, setInspected] = useState<MapNode | null>(null);
  const [peekBoard, setPeekBoard] = useState(false);
  const [endPage, setEndPage] = useState<EndPage | null>(null);
  const [zoom, setZoom] = useState(1);
  const [considered, setConsidered] = useState<Considered | null>(null);
  const [turning, setTurning] = useState(false);
  const [said, setSaid] = useState<Said>({});
  const [solo, setSolo] = useState<KrakenSettings>({ bots: 5, journey: null, useCharacters: true });
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference(GAME_ID);
  const tips = useFirstTimeTips(GAME_ID);

  const signalRef = useRef<(from: string, kind: string, what: string) => void>(() => {});
  const lan = useLanRoom<FeedTheKrakenState>({
    gameType: GAME_ID,
    initialRoomCode,
    maxPlayers: MAX_PLAYERS,
    spectatorAutoJoin: tvView.openedAsScreen,
    setLocalState: setState,
    onStateSync: (synced, payload) => {
      if (synced) setState(synced);
      else if (payload.phase === 'lobby') setState(null);
    },
    onSignal: ({ from, kind, what }) => signalRef.current(from, kind, what),
    hearSignals: hears,
    coverForHost: true,
  });
  const inRoom = Boolean(lan.roomId);
  const role = tvView.roleIn(lan);
  // A player's own device in a room with a TV: the chart is up there, not here.
  const beside = inRoom && role.sharedBoard && !role.isTv;
  useEffect(() => setHears(inRoom && !beside), [inRoom, beside]);
  useScreenAwake(inRoom || Boolean(state));

  const meId = role.isTv || !state ? null : inRoom ? lan.controlledPlayerId : state.players.find((p) => !p.isAi)?.id ?? null;
  const me = state ? getPlayer(state, meId) ?? null : null;
  const lobby = lan.lobby && withoutGhosts(lan.lobby, lan.here, lan.clientId);
  const isHost = lobby?.hostClientId === lan.clientId;
  const canHost = !inRoom || isHost;
  const away = useAwaySeats(lan.here, lan.seatOwners);
  const sound = usePartySound(GAME_ID, role.isTv || (!inRoom && !isPhone));

  // ---- The story, and what it sounds like ----
  const onStep = (e: StoryEvent, step: string, ms: number) => {
    const { play } = sound;
    if (!beside) {
      if (e.kind === 'mutiny') {
        if (step === 'closed') play('drum', 1.8);
        else if (step.startsWith('bag-')) play(bagOrder(e.bids)[Number(step.slice(4))].guns ? 'bonk' : 'tick');
        else if (step === 'count') play('drum', 1.1);
        else if (totalGuns(e.bids) >= e.threshold) { play('rumble'); play('cheer', 2); } else play(totalGuns(e.bids) ? 'groan' : 'tick');
      } else if (e.kind === 'course') {
        if (step === 'dealt') { play('whoosh'); play('drum', 1.7); }
        else if (step === 'turn') play('reveal');
        else if (step === 'sail') play('splash');
        else play(e.card.color === 'yellow' ? 'toll' : 'tick');
      } else if (e.kind === 'fed' || e.kind === 'overboard') {
        if (step === 'plank') { play('heart'); play('drum', ms / 1000); }
        else if (step === 'sea') { play('rumble'); play('heart'); }
        else if (step === 'drop') play('fall');
        else if (step === 'fall') { play('splash'); play('drum', ms / 1000); }
        else if (step === 'splash') play('splash');
        else play(e.kind === 'fed' && e.wasLeader ? 'toll' : 'groan');
      } else if (e.kind === 'victory') {
        if (step === 'hush') play('drum', 2.1);
        else if (step === 'winner') { play('win'); play('cheer', 3); }
        else if (step.startsWith('role-')) play('tick');
      } else if (e.kind === 'crossroads') { play('heart'); play('drum', 1.4); }
      else if (e.kind === 'ritual_begins') { play('toll'); play('rumble'); }
      else if (e.kind === 'ritual_done') { if (step === 'wake') play('toll'); }
      else if (step === 'knock' || step === 'grab') play('bonk');
      else if (step === 'hic') play('spin');
      else if (step === 'oath') play('drum', 2.4);
      else play('reveal');
    }
    if (!meId) return;
    // In a room with a TV: look up, something is happening. After a ritual every phone does it at the same time.
    if (beside && e.kind === 'ritual_done' && step === 'wake') buzz([30, 70, 30]);
    else if (beside && !e.kind.startsWith('ritual_') && step === planScene(e, Boolean(state?.brisk))[0].name) buzz(['fed', 'overboard', 'crossroads'].includes(e.kind) ? [45, 70, 45, 70, 110] : 16);
    if (e.kind === 'mutiny' && step === 'verdict' && e.newCaptainId === meId) buzz([60, 40, 60, 40, 160]);
    else if ('toId' in e && e.toId === meId && step === 'pass') buzz([60, 40, 160]);
    else if ('playerId' in e && e.playerId === meId && ['knock', 'oath', 'grab', 'plank'].includes(step)) buzz([90, 60, 90]);
  };
  const story = useStory(state, { brisk: Boolean(state?.brisk), phones: inRoom, hold: inRoom && lan.unsent }, onStep);
  const busy = Boolean(story?.busy);
  const taps = useMemo(() => (state ? tapsOf(state) : { done: 0, of: 0 }), [state]);
  // Letters come when the scene has been told: one that is there too early would say that the leader has just chosen.
  const told = story?.busy ? story.before : state;
  const letters = useLetters(told, (told && getPlayer(told, meId)) ?? null);

  // ---- Moves ----
  const mutate = lan.mutateShared;
  const move = useCallback<Move>((update, together = sameStep, quiet = false) => {
    if (inRoom) mutate(update, together, quiet);
    else setState((prev) => (prev ? update(prev) : prev));
  }, [inRoom, mutate]);

  // The scenes are shared, so whoever hosts decides how long they are.
  useEffect(() => {
    if (state && canHost && Boolean(state.brisk) === cutscenesEnabled) move((s) => setBrisk(s, !cutscenesEnabled), () => true);
  }, [state, canHost, cutscenesEnabled, move]);

  // ---- What the others are doing right now ----
  const beat = state ? `${state.seed}-${state.round}-${state.phase}` : '';
  useEffect(() => { setConsidered(null); setTurning(false); }, [beat]);
  useEffect(() => { setEndPage(null); }, [state?.seed]);
  useEffect(() => {
    if (!turning) return;
    sound.play('rumble');
    // A phone that lost its connection must not leave the wheel spinning.
    const drop = window.setTimeout(() => setTurning(false), 8000);
    return () => window.clearTimeout(drop);
  }, [turning, sound]);
  signalRef.current = (from, kind, what) => {
    if (kind === 'start' && role.isTv && isHost && !state && lobby?.members[0]?.clientId === from) startRoom();
    if (!state) return;
    if (kind === 'crew' && state.phase === 'appoint_team' && lan.seatOwners[state.captainId] === from) {
      const [lieutenantId, navigatorId] = what.split('-').map((id) => (getPlayer(state, id) ? id : null));
      setConsidered({ lieutenantId, navigatorId });
      sound.play('tick');
    } else if (kind === 'wheel' && state.phase === 'nav_navigator' && state.navigatorId && lan.seatOwners[state.navigatorId] === from) {
      setTurning(what === 'on');
    } else if (kind === 'face') {
      const by = state.players.find((p) => lan.seatOwners[p.id] === from);
      const face = GESTURES[Number(what)]?.[0];
      if (!by || !face) return;
      const id = Date.now();
      setSaid((all) => ({ ...all, [by.id]: { face, id } }));
      window.setTimeout(() => setSaid((all) => (all[by.id]?.id === id ? Object.fromEntries(Object.entries(all).filter(([who]) => who !== by.id)) : all)), FACE_MS);
      sound.play('hop');
    }
  };
  const onConsider = (lieutenantId: string | null, navigatorId: string | null) => {
    setConsidered({ lieutenantId, navigatorId });
    if (inRoom) lan.sendSignal('crew', `${lieutenantId ?? ''}-${navigatorId ?? ''}`);
  };
  const onWheel = (held: boolean) => {
    setTurning(held);
    if (inRoom) lan.sendSignal('wheel', held ? 'on' : 'off');
  };

  // ---- Computer players ----
  const botDelay = inRoom && !lan.connected ? null : inRoom
    ? aiRunnerDelay({
        clientId: lan.clientId, hostClientId: lan.lobby?.hostClientId ?? '',
        hostAsDisplay: Boolean(lan.lobby?.hostAsDisplay), seatOwners: lan.seatOwners, hostGone: lan.hostGone, here: lan.here,
      })
    : 0;
  const stepSince = useRef({ step: '', at: 0 });
  if (stepSince.current.step !== `${beat}-${busy}`) stepSince.current = { step: `${beat}-${busy}`, at: Date.now() };
  useEffect(() => {
    if (!state || busy || botDelay === null || state.phase === 'game_over') return;
    const plan = runSingleAiStep(state);
    if (!plan) return;
    const full = botWait(state.phase, inRoom, state.round);
    // In a ritual the others' guesses must not start the wait anew: it would drag on, and tell that the computer leads the cult.
    const wait = state.phase.startsWith('ritual_') ? Math.max(0, stepSince.current.at + full - Date.now()) : full;
    const timers = [window.setTimeout(() => move((cur) => runSingleAiStep(cur)?.nextState ?? cur, sameStep, true), wait + botDelay)];
    // It thinks out loud, like everybody else.
    if (state.phase === 'appoint_team') {
      const { lieutenantId, navigatorId } = plan.nextState;
      timers.push(window.setTimeout(() => setConsidered({ lieutenantId, navigatorId: null }), wait * 0.4));
      timers.push(window.setTimeout(() => setConsidered({ lieutenantId, navigatorId }), wait * 0.72));
    } else if (state.phase === 'nav_navigator') timers.push(window.setTimeout(() => setTurning(true), wait - 1500));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [state, busy, botDelay, inRoom, move]);

  // ---- Rooms ----
  const settings = lan.lobby ? readSettings(lan.lobby) : solo;
  const crewOf = (humans: SetupPlayerInput[], bots: number): SetupPlayerInput[] => {
    const free = CREW_AVATARS.filter((a) => !humans.some((h) => h.avatarId === a.id));
    const names = DEFAULT_AI_NAMES.filter((n) => !humans.some((h) => h.name === n));
    return [
      ...humans,
      ...Array.from({ length: bots }, (_, i) => ({ id: `p_${humans.length + i + 1}`, name: names[i % names.length], isAi: true, avatarId: free[i % free.length].id })),
    ];
  };
  function startRoom() {
    if (!lobby) return;
    const members = lobby.members.slice(0, MAX_PLAYERS);
    const animals = animalsOf(members, CREW_AVATARS, 'avatarId');
    const owners: Record<string, string> = {};
    const players = crewOf(members.map((m, i) => {
      owners[`p_${i + 1}`] = m.clientId;
      return { id: `p_${i + 1}`, name: m.name.trim() || `Player ${i + 1}`, isAi: false, avatarId: animals[i].id };
    }), settings.bots);
    if (players.length < MIN_PLAYERS) return;
    void lan.startGame(createFeedTheKrakenGame({ players, journey: journeyFor(settings, players.length), useCharacters: settings.useCharacters, seed: resolveGameSeed('') }), owners);
  }
  /** They have left. The next voyage does not wait for them, and they can take over again at any time. */
  const absent = inRoom && state?.phase === 'game_over' ? state.players.filter((p) => p.sub || (!p.isAi && away.has(p.id))) : [];
  function rematch() {
    if (!state) return;
    const next = absent.reduce((s, p) => standIn(s, p.id), createFeedTheKrakenGame({
      players: state.players.map(({ id, name, isAi, sub, avatarId }) => ({ id, name, isAi: isAi && !sub, avatarId })), journey: state.journey, useCharacters: state.useCharacters, seed: resolveGameSeed(''),
    }));
    // Two devices may press at the same time. The first one counts.
    if (inRoom) mutate((s) => (s.phase === 'game_over' ? next : s));
    else setState(next);
    window.scrollTo({ top: 0 });
  }
  const leave = async () => {
    if (inRoom) await lan.leaveRoom();
    tvView.clearView();
    setState(null);
    setOverlay(null);
  };
  /** Same room, same people, and room for more. */
  const reopen = inRoom && isHost ? () => { setOverlay(null); void lan.reopenLobby(); } : undefined;
  const setSettings = (next: Partial<KrakenSettings>) => {
    if (lan.lobby) void lan.updateSettings({ ...readSettings(lan.lobby), ...next });
  };

  // "That didn't go through" is worth a glance, not a tap.
  const { error, setError } = lan;
  useEffect(() => {
    if (!error || !state) return;
    const timer = window.setTimeout(() => setError(null), 7000);
    return () => window.clearTimeout(timer);
  }, [error, setError, state]);

  // ---- Keys ----
  const toggle = (id: Overlay) => setOverlay((o) => (o === id ? null : id));
  useBackToTurn(() => { setOverlay(null); setInspected(null); });
  const chart = (step: number) => setZoom((z) => (step === 0 ? 1 : Math.min(1.6, Math.max(1, Number((z + step).toFixed(2))))));
  const everywhere: Record<string, () => void> = {
    g: () => toggle('help'), l: () => toggle('log'), m: () => sound.setOn(!sound.on), '?': () => toggle('keys'),
    '+': () => chart(0.15), '=': () => chart(0.15), '-': () => chart(-0.15), '0': () => chart(0),
  };
  useTvHotkeys(role.isTv && Boolean(state), () => toggle('join'), everywhere);
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keysRef.current = (e) => {
    if (e.key === 'Escape' && (overlay || inspected)) { setOverlay(null); setInspected(null); return; }
    if (e.key === '?') { toggle('keys'); return; }
    if (overlay || inspected || !state || document.querySelector('dialog[open], [aria-modal="true"]')) return;
    const key = e.key.toLowerCase();
    if (/^[1-9]$/.test(key)) {
      document.querySelectorAll<HTMLButtonElement>('.ftk-do :is(.ftk-name, .ftk-course-btn, .ftk-truths button, .ftk-blind button, .ftk-bet button):not(:disabled)')[Number(key) - 1]?.click();
    } else if (key === 'enter' && !(e.target as HTMLElement)?.closest?.('button')) {
      const go = document.querySelector<HTMLButtonElement>('.ftk-do .ftk-go:not(:disabled)');
      if (go?.classList.contains('ph-hold')) go.focus();
      else go?.click();
    } else if (key === 'q' && inRoom) toggle('join');
    else if (everywhere[key]) everywhere[key]();
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    if (role.isTv) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isTypingInInput(e) && !e.ctrlKey && !e.metaKey && !e.altKey) keysRef.current(e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [role.isTv]);

  // ---- Menu and pop-ups ----
  const actions: GameMenuAction[] = [
    { id: 'help', label: 'How to play', icon: <BookOpen size={15} />, onClick: () => setOverlay('help') },
    { id: 'log', label: 'What has happened', icon: <ScrollText size={15} />, onClick: () => setOverlay('log'), disabled: !state },
    { id: 'sound', label: 'Sound', icon: sound.on ? <Volume2 size={15} /> : <VolumeX size={15} />, badge: sound.on ? 'ON' : 'OFF', keepOpen: true, onClick: () => sound.setOn(!sound.on) },
    ...(!role.isTv ? [{ id: 'tips', label: 'First-time tips', icon: <Lightbulb size={15} />, badge: tips.enabled ? 'ON' : 'OFF', keepOpen: true, onClick: () => tips.setEnabled(!tips.enabled) }] : []),
    ...(canHost ? [{ id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Film size={15} />, keepOpen: true, onClick: toggleCutscenes }] : []),
    ...(state && inRoom && state.phase !== 'game_over' ? [{ id: 'missing', label: 'Is somebody missing?', icon: <UserX size={15} />, onClick: () => setOverlay('missing') }] : []),
    ...(!isPhone ? [{ id: 'keys', label: 'Keyboard shortcuts', icon: <Keyboard size={15} />, onClick: () => setOverlay('keys') }] : []),
  ];
  const menu = (
    <GameMenu
      theme="maritime"
      // During a match in a room, the seed would tell a curious player every role. Afterwards only the host has a use for it.
      seed={!inRoom || (isHost && state?.phase === 'game_over') ? state?.seed : null}
      lan={inRoom ? { roomId: lan.roomId, connected: lan.connected, clientsCount: lan.clientsCount, url: role.inviteUrl } : null}
      actions={actions}
      onNewGame={state ? () => setOverlay('leave') : inRoom ? () => void leave() : undefined}
      newGameLabel={inRoom && !(state && isHost) ? 'Leave room' : inRoom ? 'Stop or leave' : 'New game'}
      onBackHome={onBackHome}
    />
  );
  /** On a phone the rules are one tap away, not hidden in the menu. */
  const tools = <>{isPhone && !role.isTv && <HelpButton onClick={() => setOverlay('help')} />}{menu}</>;
  const seenLog = useMemo(() => {
    if (!state || !story) return [];
    // Not a word about something the screen is only just telling.
    return state.log.filter((l) => l.id < story.untold - 1);
  }, [state, story]);

  // ---- Whom is everyone waiting for? ----
  const waitingFor = state && !busy ? getActiveActors(state).map((id) => getPlayer(state, id)!).filter((p) => !p.isAi && p.id !== meId) : [];
  // Nothing about a ritual may tell whether its leader has already chosen, or is a computer.
  const hush = isHush(story, inRoom);
  const secretly = hush || Boolean(state?.phase.startsWith('ritual_'));
  const waitsOn = !state || state.phase === 'game_over' ? null
    : secretly && (hush || !busy) ? `${state.seed}-ritual-${story!.shown.round}`
    : busy ? null : `${beat}-${getActiveActors(state).length}`;
  const waited = useSlowStep(waitsOn, 60_000);
  // Talking about the crew and the vote is half the fun, so nobody is hurried there.
  const slow = useSlowStep(waitsOn, state && ['appoint_team', 'mutiny', 'role_briefing'].includes(state.phase) ? 90_000 : 45_000);
  const mine = Boolean(state && meId) && !busy && !me?.sub && getActiveActors(state!).includes(meId!);
  useEffect(() => { if (slow && mine && !secretly) buzz([40, 80, 40]); }, [slow, mine, secretly]);
  const nudge = slow && !secretly && waitingFor.length > 0 && waitingFor.length < 3 ? `${listNames(waitingFor.map((p) => p.name))}, the whole ship is waiting for you!` : null;
  const gone = secretly ? [] : waitingFor.filter((p) => away.has(p.id)).map((p) => p.name);
  const asleep = asleepText(gone);
  // Pop-ups cover the bar that calls a player back. In a ritual it would point out the cult leader.
  const turn = mine && !secretly ? nowFor(state!, story, meId, inRoom).title : null;

  // ---- Whose phone is this? ----
  const seats = (state?.players ?? []).filter((p) => !p.isAi || p.sub).map((p) => ({ id: p.id, name: p.name, look: { emoji: animalOf(p) }, taken: Boolean(lan.here?.includes(lan.seatOwners[p.id])) }));
  useOwnAnimal(inRoom && !state && !role.isTv ? lan.lobby?.members ?? NOBODY : NOBODY, lan.clientId, CREW_AVATARS, 'avatarId', lan.updateMember);

  // ---- Another voyage? ----
  const ended = state?.phase === 'game_over' && !busy;
  const vote = useRematchVote({
    open: ended && inRoom, people: state?.players.filter((p) => !p.isAi && !away.has(p.id)) ?? [], votes: state?.again ?? [], newcomer: hasNewcomer(lan), delay: botDelay, start: rematch,
  });
  useEffect(() => {
    if (!ended || !role.isTv || endPage) return;
    const timer = window.setTimeout(() => setEndPage('truth'), WINNERS_MS);
    return () => window.clearTimeout(timer);
  }, [ended, role.isTv, endPage]);

  const scene = state && story?.busy && story.event && isScene(story.event.kind) && !state.brisk && !beside
    && !(isPhone && !role.isTv) && !hush && overlay !== 'join';
  const overlays = (
    <TurnContext.Provider value={turn}>
      {scene && (
        <StoryScene
          story={story} state={state} meId={meId} phones={inRoom} peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((p) => !p)} onDisableCutscenes={() => setCutscenesEnabled(false)}
        />
      )}
      {(overlay === 'help' || inspected) && <FeedTheKrakenHelpCard state={state} node={inspected} onClose={() => { setOverlay(null); setInspected(null); }} />}
      {overlay === 'keys' && <HotkeysGuideModal title={`${NAME} keys`} accentColor="#f4d38c" shortcuts={HOTKEYS} onClose={() => setOverlay(null)} />}
      {overlay === 'log' && (
        <aside className="ftk-log" role="dialog" aria-modal="false" aria-label="What has happened">
          <header><h2>What has happened</h2><button type="button" className="ftk-soft" onClick={() => setOverlay(null)} aria-label="Close the list"><X size={20} /></button></header>
          <TurnCall />
          <div>
            {[...new Set(seenLog.map((l) => l.round))].map((round) => (
              <section key={round}>
                <h3>Round {round}</h3>
                <ol>{seenLog.filter((l) => l.round === round).map((l) => <li key={l.id} data-tone={l.tone}>{l.text}</li>)}</ol>
              </section>
            ))}
          </div>
        </aside>
      )}
      {overlay === 'join' && inRoom && !role.isTv && (
        <PartyDialog title="Join code" onClose={() => setOverlay(null)} maxWidth={640} className="ftk-pop">
          <JackboxJoinCard gameType={GAME_ID} roomId={lan.roomId!} view={role.sharedBoard ? 'phone' : null} qrSize={170} title="Join from another device" />
        </PartyDialog>
      )}
      {overlay === 'leave' && <LeaveDialog roomId={lan.roomId} onLeave={() => void leave()} onReopen={reopen} onClose={() => setOverlay(null)} />}
      {overlay === 'missing' && state && (
        <MissingDialog
          seats={waitingFor.map((p) => ({ id: p.id, name: p.name, away: away.has(p.id) }))}
          mine={mine && !secretly}
          secret={secretly}
          waited={waited}
          onStandIn={(ids) => (secretly ? move(hurryRitual, () => true) : move((s) => ids.reduce(standIn, s)))}
          onClose={() => setOverlay(null)}
        />
      )}
    </TurnContext.Provider>
  );

  // ---- Before the match ----
  if (inRoom && lan.lobby && lobby && !state) {
    const { members } = lobby;
    const animals = animalsOf(members, CREW_AVATARS, 'avatarId');
    const options = <KrakenOptions settings={settings} people={members.length} readOnly={!isHost} onChange={setSettings} />;
    const blockedBy = members.length + settings.bots > MAX_PLAYERS ? 'Too many players. Take out a computer player' : null;
    if (role.isTv) {
      return (
        <div className="ftk-root">
          <TvLobby
            gameType={GAME_ID} gameName={NAME} roomId={lan.roomId!} lobby={lobby} isHost={isHost} seats={MAX_PLAYERS}
            minPlayers={Math.max(1, MIN_PLAYERS - settings.bots)} error={lan.error} background={FTK_ASSETS.playmat} accent="#f4d38c"
            describe={(m, i) => ({ emoji: animals[i].emoji, detail: statusOf(m, lan.here) })}
            blockedBy={blockedBy}
            options={options} howTo={HOW_TO_PLAY} bots={settings.bots}
            onKick={(id) => void lan.kickMember(id)} onStart={startRoom} onLeave={() => void leave()}
          />
        </div>
      );
    }
    return (
      <div className="ftk-root">
        <PartyLobby
          gameType={GAME_ID} gameName={NAME} roomId={lan.roomId!} lobby={lobby} clientId={lan.clientId} error={lan.error}
          minPlayers={MIN_PLAYERS} blockedBy={blockedBy} hostGone={lan.hostGone} bots={settings.bots} nameLength={12} howTo={HOW_TO_PLAY} options={options}
          lookOf={(_, i) => ({ emoji: animals[i].emoji })}
          pick={<AnimalPicker animals={CREW_AVATARS} members={lan.lobby.members} clientId={lan.clientId} metaKey="avatarId" onPick={(avatarId) => void lan.updateMember({ meta: { avatarId }, uniqueMetaKey: 'avatarId' })} />}
          onName={(name) => void lan.updateMember({ name })} onReady={(ready) => void lan.updateMember({ ready })}
          onKick={(id) => void lan.kickMember(id)} onStart={startRoom}
          onAskStart={lobby.hostAsDisplay ? () => lan.sendSignal('start') : undefined}
          onJoin={() => void lan.joinRoom(lan.roomId!, savedPlayerName())} onRules={() => setOverlay('help')} onLeave={() => void leave()}
        />
        {overlays}
      </div>
    );
  }
  if (!state || !story) {
    return (
      <div className="ftk-root">
        <PartySetup
          gameName={NAME} cover={FTK_ASSETS.cover} coverAlt="An old sailing ship in the arms of a giant Kraken"
          tagline="One ship, three secret teams, and nobody tells the truth. Steer it home, start a mutiny, or feed each other to the Kraken."
          error={lan.error} initialCode={initialRoomCode ?? ''} looking={lan.looking} menu={menu} nameLength={12} howTo={HOW_TO_PLAY}
          tv={{
            text: 'This screen becomes the sea chart. Everyone scans a code and keeps their secrets on their own phone. For 5 to 11 players.',
            button: 'Open the chart here', onOpen: () => void tvView.openTvRoom((code) => lan.createLobby(code, 'Sea chart', { bots: 0, journey: null, useCharacters: true }, { hostAsDisplay: true })),
          }}
          onJoin={(code, name) => { tvView.clearView(); void lan.joinRoom(code, name); }}
          own={{
            text: 'Everyone has the chart on their own phone or computer. Good for playing over a video call.',
            onHost: (name) => { tvView.clearView(); void lan.createLobby(generateShortRoomCode(), name || 'Player 1', { bots: 0, journey: null, useCharacters: true }); },
          }}
          solo={{
            title: 'Play the computer',
            options: <KrakenOptions settings={solo} people={1} minBots={MIN_PLAYERS - 1} onChange={(next) => setSolo((s) => ({ ...s, ...next }))} />,
            onPlay: (name, seed) => {
              tvView.clearView();
              const players = crewOf([{ id: 'p_1', name: name.trim() || 'You', isAi: false, avatarId: CREW_AVATARS[0].id }], solo.bots);
              setState(createFeedTheKrakenGame({ players, journey: journeyFor(solo, players.length), useCharacters: solo.useCharacters, seed: resolveGameSeed(seed) }));
              window.scrollTo({ top: 0 });
            },
          }}
        />
        {overlays}
      </div>
    );
  }

  // ---- The TV ----
  if (role.isTv) {
    return (
      <div className="ftk-root">
        <KrakenTv
          state={state} story={story} roomId={lan.roomId!} connected={lan.connected} menu={menu} considered={considered} turning={turning} said={said} away={away} taps={taps}
          captions={!scene} nudge={goneText(gone) ?? nudge} page={endPage ?? 'winners'} onPage={setEndPage} vote={vote} absent={absent.map((p) => p.name)} showJoin={overlay === 'join'} onShowJoin={(open) => setOverlay(open ? 'join' : null)}
          onInspect={setInspected} onRematch={isHost ? rematch : undefined} onReopen={reopen}
        />
        {overlays}
      </div>
    );
  }

  // ---- A phone that opens a running game ----
  if (!me) {
    return (
      <div className="ftk-root">
        <header className="ftk-bar"><b className="ftk-logo">{NAME}</b>{tools}</header>
        <SeatClaim seats={seats} onClaim={(id) => void lan.claimSeat(id, true)} />
        {overlays}
      </div>
    );
  }

  // ---- A player's own screen ----
  return (
    <TurnContext.Provider value={turn}>
      <CrewTable
        state={state} story={story} me={me} isPhone={isPhone} phones={inRoom} beside={beside} tips={tips} away={away} letters={letters} taps={taps}
        considered={considered} turning={turning} said={said} zoom={zoom} captions={!scene} menu={tools} connected={!inRoom || lan.connected} unsent={lan.unsent}
        error={lan.error && <p className="pl-error" role="alert">{lan.error}</p>}
        onMove={move} onConsider={onConsider} onWheel={onWheel} onReact={(face) => lan.sendSignal('face', String(face))} onInspect={setInspected}
        onLog={() => setOverlay('log')} asleep={asleep} onMissing={() => setOverlay('missing')}
        final={(
          <PlayAgain
            vote={inRoom ? vote : null} voted={Boolean(state.again?.includes(me.id))} canStart={isHost}
            onVote={() => move((s) => wantAgain(takeBack(s, me.id), me.id), () => true)} onStart={rematch} onReopen={reopen}
          />
        )}
      />
      {overlays}
    </TurnContext.Provider>
  );
};
