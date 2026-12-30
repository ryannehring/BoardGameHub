import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Film, Keyboard, Lightbulb, ScrollText, UserX, Volume2, VolumeX, X } from 'lucide-react';
import { HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { GameMenu, type GameMenuAction } from '../../hub/GameMenu';
import { JackboxJoinCard } from '../../hub/JackboxJoinCard';
import { aiRunnerDelay } from '../../hub/aiRunnerDelay';
import { BackAgain } from '../../hub/BackAgain';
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
import { useWait } from '../../hub/useSteps';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone } from '../../hub/useViewport';
import { asleepText, goneText, listNames } from '../../hub/words';
import { BOTC_ASSETS } from './assets';
import { BotcHelpCard } from './BotcHelpCard';
import type { Move } from './Choose';
import { createBotcGame } from './engine';
import { Grimoire } from './Grimoire';
import { HOW_TO_PLAY } from './howto';
import { dayName, holdingUp, nowFor } from './now';
import { PersonDetail } from './People';
import { ANIMALS, animalOf } from './pieces';
import { chooseFor, needsTeller, nextStep, standIn, takeBack, tellAgain, tellByItself } from './run';
import { byId, isTraveller } from './scriptCore';
import { setBrisk, wantAgain } from './scriptEngine';
import { isLast, isScene, planScene, useStory } from './story';
import { StoryScene } from './StoryScenes';
import { useSpeech, useWhisper } from './TownBoard';
import { botSeats, DEFAULT_SETTINGS, MAX_MEMBERS, MIN_VILLAGE, readSettings, seatsFor, spread, TownOptions, townOf, travellerOf, TravellerPicker, type TownSettings } from './TownLobby';
import { TownTable } from './TownTable';
import { TownTv, type EndPage } from './TownTv';
import type { BotcGameState, BotcSetupConfig, StoryEvent } from './types';
import './clocktower.css';

const GAME_ID = 'blood-on-the-clocktower' as const;
const NAME = 'Blood on the Clocktower';
/** The place of whoever tells the story and does not play */
const TELLER = '__storyteller__';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1–9'], label: 'Choose a name or an answer' },
  { keys: ['Enter'], label: 'Confirm' },
  { keys: ['Y', 'N'], label: 'Vote yes or no' },
  { keys: ['P'], label: 'Peek at the town during a scene' },
  { keys: ['G'], label: 'How to play, and all characters' },
  { keys: ['L'], label: 'What has happened so far' },
  { keys: ['M'], label: 'Sound on or off' },
  { keys: ['Q'], label: 'Join code' },
  { keys: ['F'], label: 'Full screen (TV)' },
  { keys: ['?'], label: 'Show or hide this list' },
  { keys: ['Esc'], label: 'Close what is open' },
];

/** The town stays up this long before the TV shows what really happened. */
const WINNERS_MS = 14_000;
/** A move that got lost on the way is tried again. */
const TRY_AGAIN_MS = 5000;
/** How often the clock hand looks if somebody is still talking. */
const LISTEN_MS = 300;
const NOBODY: readonly LobbyMember[] = [];

type Overlay = 'help' | 'keys' | 'log' | 'join' | 'leave' | 'missing';

/** Whole seconds until then, or null if nothing is being counted. */
function useSecondsTo(end: number | null): number | null {
  const left = () => (end === null ? null : Math.max(0, Math.ceil((end - Date.now()) / 1000)));
  const [, show] = useState(left);
  const look = useRef(left);
  look.current = left;
  useEffect(() => {
    if (end === null) return;
    const tick = () => show(look.current());
    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [end]);
  return left();
}

export const BloodOnTheClocktowerApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const isPhone = useIsPhone();
  const tvView = useTvView(GAME_ID, isPhone);
  const [state, setState] = useState<BotcGameState | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [inspected, setInspected] = useState<string | null>(null);
  const [peekBoard, setPeekBoard] = useState(false);
  const [endPage, setEndPage] = useState<EndPage | null>(null);
  const [solo, setSolo] = useState<TownSettings>({ ...DEFAULT_SETTINGS, bots: 6 });
  const [tells, setTells] = useState(false);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference(GAME_ID);
  const tips = useFirstTimeTips(GAME_ID);

  const signalRef = useRef<(from: string, kind: string) => void>(() => {});
  /** Only the TV listens: a phone may ask it to start the game. */
  const [hears, setHears] = useState(false);
  const lan = useLanRoom<BotcGameState>({
    gameType: GAME_ID,
    initialRoomCode,
    maxPlayers: MAX_MEMBERS,
    spectatorAutoJoin: tvView.openedAsScreen,
    setLocalState: setState,
    onStateSync: (synced, payload) => {
      if (synced) setState(synced);
      else if (payload.phase === 'lobby') setState(null);
    },
    onSignal: ({ from, kind }) => signalRef.current(from, kind),
    hearSignals: hears,
    coverForHost: true,
  });
  const inRoom = Boolean(lan.roomId);
  const role = tvView.roleIn(lan);
  useEffect(() => setHears(role.isTv), [role.isTv]);
  // A player’s own device in a room with a TV: the town is up there, not here.
  const beside = inRoom && role.sharedBoard && !role.isTv;
  useScreenAwake(inRoom || Boolean(state));

  const hasBook = Boolean(state) && !role.isTv && (inRoom ? lan.seatOwners[TELLER] === lan.clientId : state!.storytellerMode === 'human');
  /** False while the app tells the story, because the Storyteller’s phone was asleep. */
  const isTeller = hasBook && (state!.storytellerMode === 'human' || state!.phase === 'game_over');
  const meId = role.isTv || !state || isTeller ? null : inRoom ? lan.controlledPlayerId : state.players.find((p) => !p.isAI)?.id ?? null;
  const me = state ? byId(state, meId) ?? null : null;
  const lobby = lan.lobby && withoutGhosts(lan.lobby, lan.here, lan.clientId);
  const isHost = lobby?.hostClientId === lan.clientId;
  const canHost = !inRoom || isHost;
  const away = useAwaySeats(lan.here, lan.seatOwners);
  const sound = usePartySound(GAME_ID, role.isTv || (!inRoom && !isPhone));

  // ---- The story, and what it sounds like ----
  const onStep = (e: StoryEvent, step: string, ms: number) => {
    const { play } = sound;
    const last = Boolean(state && isLast(state, e));
    if (!beside) {
      if (e.kind === 'dusk') {
        if (step === 'gather') play('arrive', state!.players.length);
        else if (step === 'deal') play('deal', state!.players.length);
        else { play('toll'); play('fall'); }
      }
      else if (e.kind === 'dawn') {
        if (step === 'sunrise') play('rise');
        else if (step === 'hush') { play('heart'); play('drum', ms / 1000); }
        else if (step.startsWith('dead-')) { play('toll'); play('groan'); }
        else if (step.startsWith('back-')) play('good');
        else if (step === 'few') { play('heart'); play('drum', 2.4); }
        else if (e.day > 1) play('cheer');
      } else if (e.kind === 'nominated') { play(step === 'stand' ? 'whoosh' : 'bonk'); if (step === 'point') play('drum', 1.4); }
      else if (e.kind === 'counted') {
        if (step === 'sum') play('drum', ms / 1000);
        else play({ block: 'toll', tie: 'spin', safe: 'good', exiled: 'fall', unharmed: 'spin', stays: 'good' }[e.result] as 'toll');
      } else if (e.kind === 'execution') {
        if (step === 'virgin') play('reveal');
        else if (step === 'walk') { play('toll'); play('drum', ms / 1000); }
        else if (step === 'ask') { play('heart'); play('drum', ms / 1000); }
        else if (e.outcome === 'lives') play('good');
        else { play('fall'); if (!last) play('groan'); }
      } else if (e.kind === 'shot') {
        if (step === 'draw') play('reveal');
        else if (step === 'aim') { play('heart'); play('drum', ms / 1000); }
        else if (step === 'fly') play('whoosh');
        else if (!e.hit) { play('tick'); play('spin'); }
        else { play('bonk'); if (!last) play('groan'); }
      } else if (e.kind === 'cursed') play(step === 'dead' ? 'groan' : 'spin');
      else if (e.kind === 'victory') {
        if (step === 'hush') play('drum', ms / 1000);
        else if (step === 'winner') { play(e.winner === 'good' ? 'win' : 'rumble'); play('cheer', 3); }
        else if (step.startsWith('role-')) play('tick');
      } else play(e.kind === 'news' ? 'reveal' : 'tick');
    }
    if (!meId && !isTeller) return;
    // In a room with a TV: look up, something is happening. In the morning every phone does it at the same time.
    if (beside && state && step !== 'fall' && step === planScene(e, state, Boolean(state.brisk))[0].name) buzz(e.kind === 'dawn' ? [30, 70, 30] : 16);
    if (!meId) return;
    if (e.kind === 'dawn' && step === `dead-${e.died.indexOf(meId)}`) buzz([90, 60, 200]);
    else if (e.kind === 'nominated' && step === 'point' && e.whoId === meId) buzz([60, 40, 60, 40, 160]);
    else if (e.kind === 'counted' && step === 'verdict' && e.whoId === meId) buzz([60, 40, 160]);
    else if ((e.kind === 'execution' || e.kind === 'shot') && (step === 'walk' || step === 'aim' || step === 'virgin') && e.whoId === meId) buzz([90, 60, 90]);
  };
  /** This page was there before the match began, so it sees it from the first evening on. Any other one jumps in. */
  const sawStart = useRef(false);
  const story = useStory(state, { brisk: Boolean(state?.brisk), fromStart: sawStart.current, hold: inRoom && lan.unsent }, onStep);
  useEffect(() => { sawStart.current = state ? state.phase === 'game_over' : lan.phase === 'lobby'; }, [state, lan.phase]);
  const busy = Boolean(story?.busy);
  // Nobody talks over the clock hand while it counts.
  const speech = useSpeech(state, busy || state?.nomination?.counted !== undefined);
  const whisper = useWhisper(state, busy || Boolean(speech));
  const { play } = sound;
  const hush = whisper?.id;
  useEffect(() => { if (hush && !beside) play('whoosh'); }, [hush, beside, play]);
  const heard = speech?.id;
  useEffect(() => { if (heard && !beside) play('hop'); }, [heard, beside, play]);
  // The hand ticks on, and every raised hand sounds a little different.
  const nom = state?.nomination;
  const at = busy ? undefined : nom?.counted;
  const lastVote = at ? nom!.votes[nom!.clockOrder[at - 1]] : undefined;
  useEffect(() => { if (at !== undefined && !beside) play(lastVote === 'yes' ? 'bonk' : 'tick'); }, [at, lastVote, beside, play]);

  // ---- Moves ----
  const mutate = lan.mutateShared;
  const move = useCallback<Move>((update, still = (before, now) => before.phase === now.phase && before.day === now.day, quiet = false) => {
    if (inRoom) mutate(update, still, quiet);
    else setState((prev) => (prev ? update(prev) : prev));
  }, [inRoom, mutate]);

  // The scenes are shared, so whoever hosts decides whether they play.
  useEffect(() => {
    if (state && canHost && Boolean(state.brisk) === cutscenesEnabled) move((s) => setBrisk(s, !cutscenesEnabled), () => true);
  }, [state, canHost, cutscenesEnabled, move]);

  signalRef.current = (from, kind) => {
    if (kind === 'start' && role.isTv && isHost && !state && lobby?.members[0]?.clientId === from) startRoom();
  };

  // ---- What the town does by itself ----
  const botDelay = inRoom && !lan.connected ? null : inRoom
    ? aiRunnerDelay({
        clientId: lan.clientId, hostClientId: lan.lobby?.hostClientId ?? '',
        hostAsDisplay: Boolean(lan.lobby?.hostAsDisplay), seatOwners: lan.seatOwners, hostGone: lan.hostGone, here: lan.here,
      })
    : 0;
  const step = useMemo(() => (state && !busy ? nextStep(state, away) : null), [state, busy, away]);
  const stepKey = step?.key ?? null;
  const stepWait = step?.wait ?? 0;
  const stepSince = useWait('bgh.clocktower.wait', stepKey && `${state!.seed} ${stepKey}`, stepWait);
  const awayRef = useRef(away);
  awayRef.current = away;
  const talking = useRef(false);
  talking.current = Boolean(speech);
  useEffect(() => {
    if (!stepKey || botDelay === null) return;
    let timer = window.setTimeout(function go() {
      // Everybody has voted, but the words of whoever was accused are still up there.
      if (stepKey.startsWith('count-') && talking.current) { timer = window.setTimeout(go, LISTEN_MS); return; }
      move((s) => { const now = nextStep(s, awayRef.current); return now?.key === stepKey ? now.run(s) : s; }, () => true, true);
      timer = window.setTimeout(go, TRY_AGAIN_MS);
    }, stepSince + stepWait + botDelay - Date.now());
    return () => window.clearTimeout(timer);
  }, [stepKey, stepSince, stepWait, botDelay, move]);
  const secondsLeft = useSecondsTo(step?.counted ? stepSince + stepWait : null);
  const lastCall = step?.what === 'dusk' ? secondsLeft : null;
  const hurry = step?.what === 'count' ? secondsLeft : null;
  const sunrise = step?.what === 'dawn' ? secondsLeft : null;

  // ---- Games ----
  const settings = lan.lobby ? readSettings(lan.lobby) : solo;
  const newGame = (seats: BotcSetupConfig['seats'], scriptId: TownSettings['scriptId'], teller: string | null, seed = '') =>
    createBotcGame({ seed: resolveGameSeed(seed), scriptId, seats, together: inRoom, storytellerMode: teller ? 'human' : 'auto', storytellerClientId: teller });
  function startRoom() {
    if (!lobby) return;
    const members = lobby.members.slice(0, MAX_MEMBERS);
    const town = townOf(members, settings);
    if (town.village < MIN_VILLAGE || town.blockedBy) return;
    const { seats, owners } = seatsFor(members, settings);
    if (town.teller) owners[TELLER] = town.teller.clientId;
    void lan.startGame(newGame(seats, settings.scriptId, town.teller?.clientId ?? null), owners);
  }
  /** They have left. The next match does not wait for them, and they can take over again at any time. */
  const absent = inRoom && state?.phase === 'game_over' ? state.players.filter((p) => p.sub || (!p.isAI && away.has(p.id))) : [];
  function rematch() {
    if (!state) return;
    const teller = !inRoom ? (state.storytellerMode === 'human' ? 'me' : null) : away.has(TELLER) ? null : lan.seatOwners[TELLER] ?? null;
    const next = absent.reduce((s, p) => standIn(s, p.id), newGame(
      state.players.map((p) => ({ id: p.id, name: p.name, isAI: p.isAI && !p.sub, look: p.look, travellerId: isTraveller(p) ? p.roleId : undefined })),
      state.scriptId, teller
    ));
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
  const setSettings = (next: Partial<TownSettings>) => {
    if (lan.lobby) void lan.updateSettings({ ...readSettings(lan.lobby), ...next });
  };

  // “That didn’t go through” is worth a glance, not a tap.
  const { error, setError } = lan;
  useEffect(() => {
    if (!error || !state) return;
    const timer = window.setTimeout(() => setError(null), 7000);
    return () => window.clearTimeout(timer);
  }, [error, setError, state]);

  // ---- Keys ----
  const toggle = (id: Overlay) => setOverlay((o) => (o === id ? null : id));
  useBackToTurn(() => { setOverlay(null); setInspected(null); });
  const everywhere: Record<string, () => void> = { g: () => toggle('help'), l: () => toggle('log'), m: () => sound.setOn(!sound.on), '?': () => toggle('keys') };
  useTvHotkeys(role.isTv && Boolean(state), () => toggle('join'), everywhere);
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keysRef.current = (e) => {
    if (e.key === 'Escape' && (overlay || inspected)) { setOverlay(null); setInspected(null); return; }
    if (e.key === '?') { toggle('keys'); return; }
    if (overlay || !state || document.querySelector('dialog[open], [aria-modal="true"]')) return;
    const key = e.key.toLowerCase();
    const click = (what: string, n = 0) => document.querySelectorAll<HTMLButtonElement>(what)[n]?.click();
    if (/^[1-9]$/.test(key)) click('.ct-do:not([hidden]) :is(.ct-name, .ct-options button, .ct-chars button, .ct-deed):not(:disabled)', Number(key) - 1);
    else if (key === 'y' || key === 'n') click(`.ct-vote button[data-way="${key === 'y' ? 'yes' : 'no'}"]:not(:disabled)`);
    else if (key === 'enter' && !(e.target as HTMLElement)?.closest?.('button')) {
      const go = document.querySelector<HTMLButtonElement>('.ct-do:not([hidden]) .ct-go:not(:disabled)');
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

  // ---- Menu ----
  const actions: GameMenuAction[] = [
    { id: 'help', label: 'How to play', icon: <BookOpen size={15} />, onClick: () => setOverlay('help') },
    { id: 'log', label: 'What has happened', icon: <ScrollText size={15} />, onClick: () => setOverlay('log'), disabled: !state },
    { id: 'sound', label: beside ? 'Sound on this phone, too' : 'Sound', icon: sound.on ? <Volume2 size={15} /> : <VolumeX size={15} />, badge: sound.on ? 'ON' : 'OFF', keepOpen: true, onClick: () => sound.setOn(!sound.on) },
    ...(!role.isTv ? [{ id: 'tips', label: 'First-time tips', icon: <Lightbulb size={15} />, badge: tips.enabled ? 'ON' : 'OFF', keepOpen: true, onClick: () => tips.setEnabled(!tips.enabled) }] : []),
    ...(canHost ? [{ id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Film size={15} />, keepOpen: true, onClick: toggleCutscenes }] : []),
    ...(state && inRoom && state.phase !== 'game_over' ? [{ id: 'missing', label: 'Is somebody missing?', icon: <UserX size={15} />, onClick: () => setOverlay('missing') }] : []),
    ...(!isPhone ? [{ id: 'keys', label: 'Keyboard shortcuts', icon: <Keyboard size={15} />, onClick: () => setOverlay('keys') }] : []),
  ];
  const menu = (
    <GameMenu
      theme="burgundy"
      // During a match in a room, the seed would tell a curious player every character.
      seed={!inRoom || state?.phase === 'game_over' ? state?.seed : null}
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
    return state.log.filter((l) => l.public && l.id < story.untold - 1).reverse();
  }, [state, story]);

  // ---- Whom is everybody waiting for? ----
  const asked = state?.v2?.prompt;
  const playing = Boolean(state?.v2) && !busy && state!.phase !== 'game_over';
  // Only one player is awake now, and that is nobody’s business.
  const secretly = Boolean(playing && asked && asked.to !== 'st' && !asked.public);
  const sleepers = !playing ? [] : secretly ? [byId(state!, asked!.to)!].filter((p) => !p.isAI) : holdingUp(state!);
  const waitingFor = sleepers.filter((p) => p.id !== meId);
  const waitsOn = sleepers.length ? `${state!.day}-${state!.phase}-${state!.nomination?.nomineeId ?? ''}-${asked?.id ?? ''}-${sleepers.length}` : null;
  const waited = useSlowStep(waitsOn, 60_000);
  // To read a message takes no thinking.
  const slow = useSlowStep(waitsOn, state?.phase === 'night_info' ? 22_000 : 45_000);
  const now = state?.v2 && meId ? nowFor(state, story, meId, inRoom) : null;
  const mine = Boolean(now?.mine) && !busy;
  useEffect(() => { if (slow && mine && !secretly) buzz([40, 80, 40]); }, [slow, mine, secretly]);
  const nudge = !slow ? null
    : secretly ? 'Somebody still has to choose. Look at your phone, all of you!'
    : waitingFor.length > 0 && waitingFor.length < 4 ? `${listNames(waitingFor.map((p) => p.name))}, the whole town is waiting for you!` : null;
  const tellerAway = playing && state!.storytellerMode === 'human' && away.has(TELLER);
  const gone = secretly ? [] : [...waitingFor.filter((p) => away.has(p.id)).map((p) => p.name), ...(tellerAway && needsTeller(state!, away) ? ['The Storyteller'] : [])];
  const asleep = asleepText(gone);
  // Whoever is accused gains from every vote that is missing. Somebody else decides when it goes on, if there is anybody.
  const accused = Boolean(me && playing && state!.phase === 'day_voting' && state!.nomination?.nomineeId === me.id
    && state!.players.some((p) => !p.isAI && p.id !== me.id && !away.has(p.id) && !sleepers.includes(p)));

  // ---- Whose phone is this? ----
  const seats = [
    ...(state?.players ?? []).filter((p) => !p.isAI || p.sub).map((p) => ({ id: p.id, name: p.name, look: { emoji: animalOf(p) } })),
    ...(lan.seatOwners[TELLER] ? [{ id: TELLER, name: 'the Storyteller', look: { emoji: '📖' } }] : []),
  ].map((x) => ({ ...x, taken: Boolean(lan.here?.includes(lan.seatOwners[x.id])) }));
  useOwnAnimal(inRoom && !state && !role.isTv ? lan.lobby?.members ?? NOBODY : NOBODY, lan.clientId, ANIMALS, 'look', lan.updateMember);

  // ---- One more? ----
  const ended = state?.phase === 'game_over' && !busy;
  const vote = useRematchVote({
    open: ended && inRoom, people: state?.players.filter((p) => !p.isAI && !away.has(p.id)) ?? [], votes: state?.again ?? [], newcomer: hasNewcomer(lan), delay: botDelay, start: rematch,
  });
  useEffect(() => { setEndPage(null); }, [state?.seed]);
  useEffect(() => {
    if (!ended || !role.isTv || endPage) return;
    const timer = window.setTimeout(() => setEndPage('truth'), WINNERS_MS);
    return () => window.clearTimeout(timer);
  }, [ended, role.isTv, endPage]);

  const scene = state && story?.busy && story.event && isScene(story.event.kind) && !state.brisk && !beside && !(isPhone && !role.isTv) && overlay !== 'join';
  const shown = story?.shown ?? state;
  const looked = shown && role.isTv ? byId(shown, inspected) : undefined;
  const overlays = (
    <TurnContext.Provider value={mine ? now!.title : null}>
      {scene && (
        <StoryScene
          story={story} state={state} meId={meId} phones={inRoom} peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((p) => !p)} onDisableCutscenes={() => setCutscenesEnabled(false)}
        />
      )}
      {overlay === 'help' && <BotcHelpCard state={state} scriptId={settings.scriptId} onClose={() => setOverlay(null)} />}
      {overlay === 'keys' && <HotkeysGuideModal title={`${NAME} keys`} accentColor="#f0c56a" shortcuts={HOTKEYS} onClose={() => setOverlay(null)} />}
      {overlay === 'log' && (
        <aside className="ct-log" role="dialog" aria-modal="false" aria-label="What has happened">
          <header><h2>What has happened</h2><button type="button" className="ct-soft" onClick={() => setOverlay(null)} aria-label="Close the list"><X size={20} /></button></header>
          <TurnCall />
          <ol>{seenLog.map((l) => <li key={l.id} data-night={l.phase.startsWith('night') || undefined}><small>{dayName(l.day, l.phase.startsWith('night'))}</small>{l.text}</li>)}</ol>
        </aside>
      )}
      {looked && shown && (
        <PartyDialog title={`${animalOf(looked)} ${looked.name}`} onClose={() => setInspected(null)} className="ct-pop"><PersonDetail state={shown} player={looked} meId={null} /></PartyDialog>
      )}
      {overlay === 'join' && inRoom && !role.isTv && (
        <PartyDialog title="Join code" onClose={() => setOverlay(null)} maxWidth={640} className="ct-pop">
          <JackboxJoinCard gameType={GAME_ID} roomId={lan.roomId!} view={role.sharedBoard ? 'phone' : null} qrSize={170} title="Join from another device" />
        </PartyDialog>
      )}
      {overlay === 'leave' && <LeaveDialog roomId={lan.roomId} onLeave={() => void leave()} onReopen={reopen} onClose={() => setOverlay(null)} />}
      {overlay === 'missing' && state && (
        <MissingDialog
          seats={[
            ...waitingFor.map((p) => ({ id: p.id, name: p.name, away: away.has(p.id) })),
            ...(tellerAway && !secretly ? [{ id: TELLER, name: 'The Storyteller', away: true, action: 'Let the app tell the rest' }] : []),
          ]}
          mine={mine} secret={secretly} waited={waited} blocked={accused ? 'The vote is about you, so one of the others has to decide whether to wait any longer.' : null}
          onStandIn={(ids) => move((s) => ids.reduce((at, id) => (id === TELLER ? tellByItself(at) : secretly ? chooseFor(at, id) : standIn(at, id)), s))} onClose={() => setOverlay(null)}
        />
      )}
    </TurnContext.Provider>
  );

  // ---- Before the match ----
  if (inRoom && lan.lobby && lobby && !state) {
    const { members } = lobby;
    const animals = animalsOf(members, ANIMALS, 'look');
    const town = townOf(members, settings);
    const options = <TownOptions settings={settings} members={members} readOnly={!isHost} onChange={setSettings} />;
    const jobOf = (m: LobbyMember) => {
      const guest = travellerOf(m, settings.scriptId);
      return m.clientId === settings.storyteller ? 'Storyteller' : guest ? 'Guest' : null;
    };
    if (role.isTv) {
      return (
        <div className="ct-root">
          <TvLobby
            gameType={GAME_ID} gameName={NAME} roomId={lan.roomId!} lobby={lobby} isHost={isHost} seats={Math.min(MAX_MEMBERS, Math.max(12, members.length + 1))}
            minPlayers={Math.max(1, town.needed - settings.bots)} error={lan.error} background={BOTC_ASSETS.bgTabletop} accent="#f0c56a"
            describe={(m, i) => ({ emoji: animals[i].emoji, detail: jobOf(m) ?? statusOf(m, lan.here) })}
            blockedBy={town.blockedBy} options={options} howTo={HOW_TO_PLAY} bots={settings.bots + settings.guests}
            playing={town.people.length + settings.bots + settings.guests}
            onKick={(id) => void lan.kickMember(id)} onStart={startRoom} onLeave={() => void leave()}
          />
        </div>
      );
    }
    const mineNow = members.find((m) => m.clientId === lan.clientId);
    return (
      <div className="ct-root">
        <PartyLobby
          gameType={GAME_ID} gameName={NAME} roomId={lan.roomId!} lobby={lobby} clientId={lan.clientId} error={lan.error}
          minPlayers={town.needed + settings.guests} blockedBy={town.blockedBy} hostGone={lan.hostGone} bots={settings.bots + settings.guests} nameLength={12} howTo={HOW_TO_PLAY} options={options}
          lookOf={(_, i) => ({ emoji: animals[i].emoji })}
          pick={(
            <>
              <AnimalPicker animals={ANIMALS} members={lan.lobby.members} clientId={lan.clientId} metaKey="look" onPick={(look) => void lan.updateMember({ meta: { look }, uniqueMetaKey: 'look' })} />
              {settings.storyteller === lan.clientId
                ? <p className="ct-fine">📖 You are the Storyteller: you run the game and see everything.</p>
                : <TravellerPicker scriptId={settings.scriptId} value={travellerOf(mineNow, settings.scriptId)} onPick={(id) => void lan.updateMember(id ? { meta: { travellerId: id }, uniqueMetaKey: 'travellerId' } : { meta: { travellerId: '' } })} />}
            </>
          )}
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
      <div className="ct-root">
        <PartySetup
          gameName={NAME} cover={BOTC_ASSETS.cover} coverAlt="A town square at night, under a tall clock tower"
          tagline="Somebody in this town is the Demon. By night it kills, and by day it sits among you and lies. Talk, vote, and find it in time."
          error={lan.error} initialCode={initialRoomCode ?? ''} looking={lan.looking} menu={menu} nameLength={12} howTo={HOW_TO_PLAY}
          tv={{
            text: 'This screen becomes the town square. Everybody scans a code and keeps their secrets on their own phone. For 5 to 20 players.',
            button: 'Open the town here', onOpen: () => void tvView.openTvRoom((code) => lan.createLobby(code, 'Town square', { ...DEFAULT_SETTINGS }, { hostAsDisplay: true })),
          }}
          onJoin={(code, name) => { tvView.clearView(); void lan.joinRoom(code, name); }}
          own={{
            text: 'Everybody has the town on their own phone or computer. Good for playing over a video call.',
            onHost: (name) => { tvView.clearView(); void lan.createLobby(generateShortRoomCode(), name || 'Player 1', { ...DEFAULT_SETTINGS }); },
          }}
          solo={{
            title: 'Play the computer',
            options: (
              <TownOptions
                solo settings={solo} tells={tells} onChange={(next) => setSolo((s) => ({ ...s, ...next }))}
                onTells={(on) => { setTells(on); setSolo((s) => ({ ...s, bots: Math.min(15, Math.max(MIN_VILLAGE - (on ? 0 : 1), s.bots + (on ? 1 : -1))) })); }}
              />
            ),
            onPlay: (name, seed) => {
              tvView.clearView();
              const people: BotcSetupConfig['seats'] = tells ? [] : [{ name: name.trim() || 'You', isAI: false, look: ANIMALS[0].id }];
              sawStart.current = true;
              setState(newGame(spread(people, botSeats(people, solo.bots, solo.guests, solo.scriptId)), solo.scriptId, tells ? 'me' : null, seed));
              window.scrollTo({ top: 0 });
            },
          }}
        />
        {overlays}
      </div>
    );
  }
  if (!state.v2) {
    return (
      <div className="ct-root">
        <header className="ct-bar"><b className="ct-logo">{NAME}</b>{menu}</header>
        <section className="ct-old">
          <h2>This game comes from an older version</h2>
          <p>It can’t be played on. Start a new one, it only takes a moment.</p>
          <button type="button" className="ct-go" onClick={() => (reopen ? reopen() : void leave())}>{reopen ? 'Back to the waiting room' : 'Start over'}</button>
        </section>
        {overlays}
      </div>
    );
  }

  // ---- The TV ----
  if (role.isTv) {
    return (
      <div className="ct-root">
        <TownTv
          state={state} story={story} roomId={lan.roomId!} connected={lan.connected} menu={menu} away={away} speech={speech} whisper={whisper} lastCall={lastCall} hurry={hurry} sunrise={sunrise} nudge={goneText(gone) ?? nudge}
          page={endPage ?? 'winners'} onPage={setEndPage} vote={vote} absent={absent.map((p) => p.name)} showJoin={overlay === 'join'} onShowJoin={(open) => setOverlay(open ? 'join' : null)}
          onInspect={setInspected} onRematch={isHost ? rematch : undefined} onReopen={reopen}
        />
        {overlays}
      </div>
    );
  }

  const online = !inRoom || lan.connected;
  const problem = lan.error && <p className="pl-error" role="alert">{lan.error}</p>;

  // ---- Whoever tells the story ----
  if (isTeller) {
    return (
      <>
        <Grimoire
          state={state} story={story} isPhone={isPhone} beside={beside} tips={tips} away={away} speech={speech} whisper={whisper} menu={tools} connected={online} unsent={lan.unsent} error={problem} onMove={move}
          final={<PlayAgain vote={null} voted={false} canStart onVote={rematch} onStart={rematch} onReopen={reopen} />}
        />
        {overlays}
      </>
    );
  }

  // ---- A Storyteller who was away ----
  if (hasBook) {
    return (
      <div className="ct-root">
        <header className="ct-bar"><b className="ct-logo">📖 Storyteller</b>{tools}</header>
        {problem}
        <div className="ct-away">
          <BackAgain label="I’m back! I tell the story" onBack={() => move((s) => tellAgain(s, lan.clientId), () => true)}>
            You were away for a while, so the app tells the story, and the others could go on.
          </BackAgain>
        </div>
        {overlays}
      </div>
    );
  }

  // ---- A phone that opens a running game ----
  if (!me) {
    return (
      <div className="ct-root">
        <header className="ct-bar"><b className="ct-logo">{NAME}</b>{tools}</header>
        <SeatClaim seats={seats} onClaim={(id) => void lan.claimSeat(id, true)} />
        {overlays}
      </div>
    );
  }

  // ---- A player’s own screen ----
  return (
    <TurnContext.Provider value={mine ? now!.title : null}>
      <TownTable
        state={state} story={story} me={me} isPhone={isPhone} phones={inRoom} beside={beside} tips={tips} away={away} speech={speech} whisper={whisper} lastCall={lastCall} hurry={hurry} sunrise={sunrise} nudge={nudge}
        menu={tools} connected={online} unsent={lan.unsent} error={problem} onMove={move} onLog={() => setOverlay('log')} asleep={accused ? null : asleep} onMissing={() => setOverlay('missing')} waited={slow && !accused}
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
