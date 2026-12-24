import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Clock3, Film, Keyboard, Lightbulb, Moon, ScrollText, UserX, Volume2, VolumeX, X } from 'lucide-react';
import { HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { GameMenu, type GameMenuAction } from '../../hub/GameMenu';
import { JackboxJoinCard } from '../../hub/JackboxJoinCard';
import { aiRunnerDelay } from '../../hub/aiRunnerDelay';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { AWAY_NOW, BackAgain } from '../../hub/BackAgain';
import { HelpButton, NowBar, TurnCall, TurnContext, buzz, savedPlayerName, useBackToTurn, useFirstTimeTips, useMatchMemory, useScreenAwake } from '../../hub/partyCoach';
import { LeaveDialog, MissingDialog, PartyDialog } from '../../hub/PartyDialog';
import { PartyLobby, PartySetup, SeatClaim, statusOf, withoutGhosts } from '../../hub/partyLobby';
import { usePartySound } from '../../hub/partySound';
import { hasNewcomer, PlayAgain, useRematchVote } from '../../hub/PlayAgain';
import { resolveGameSeed } from '../../hub/random';
import { TvLobby, useTvHotkeys, useTvView } from '../../hub/tvRoom';
import type { GameAppProps } from '../../hub/types';
import { useAwaySeats, useSlowStep } from '../../hub/useAwaySeats';
import { asleepText, goneText, offlineNow } from '../../hub/words';
import { useLanRoom } from '../../hub/useLanRoom';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useMediaQuery } from '../../hub/useViewport';
import { chooseDerbyAction } from './ai';
import { DERBY_ART } from './assets';
import { WhoBetWhat } from './BeforeRace';
import { useCheers, useDrumroll } from './cheers';
import { BOT_NAMES, GAME_ID, MASCOTS, MASCOT_IDS, MAX_PLAYERS, MIN_PLAYERS, TOTAL_RACES } from './data';
import { DerbyOptions, PracticeButton, lookOf, readSettings, type DerbySettings } from './DerbyLobby';
import { DerbyScene } from './DerbyScenes';
import { DerbyTv, EnvelopeBoard } from './DerbyTv';
import { applyDerby, createDerby, getPlayer, isFinal, openSlips, stakes, waitingFor, winnings } from './engine';
import { FoamheadDerbyHelpCard, MascotCard } from './FoamheadDerbyHelpCard';
import { HOW_TO_PLAY } from './howto';
import { NachoButton, NachoRain, PATIENCE_MS, useTosses } from './nachos';
import { OddsBoard } from './OddsBoard';
import { ChampionBoard, PayoutShow } from './PayoutShow';
import { cashText, nowFor, useCrowning, usePayoutShow, type Now } from './payout';
import { PlayerDot, signedMoney } from './pieces';
import { BRISK_PACE, SHOW_PACE, isTense, useClosing, useLineup, useOpening, usedCards, useQuietBoard, useRacePlayback, type Step } from './playback';
import { PlayerPanel } from './PlayerPanel';
import { RaceStage } from './RaceStage';
import { SecretBoard } from './Suspects';
import { valueNow } from './tally';
import type { DerbyAction, DerbySeat, DerbyState, FlipRecord, MascotId, Slip } from './types';
import './foamhead-derby.css';

const NAME = 'Foamhead Derby';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1–9'], label: 'Choose a slip, a secret card or a suspect' },
  { keys: ['Enter'], label: 'Take it, seal it, flip it, or carry on' },
  { keys: ['K'], label: 'Peek at the next card (your flip, once per race)' },
  { keys: ['B'], label: 'Bury the card you peeked at' },
  { keys: ['P'], label: 'Peek at the board during a cutscene' },
  { keys: ['G'], label: 'How to play' },
  { keys: ['L'], label: 'Race log' },
  { keys: ['M'], label: 'Sound on or off' },
  { keys: ['Q'], label: 'Join code' },
  { keys: ['F'], label: 'Full screen (TV)' },
  { keys: ['?'], label: 'Show or hide this list' },
  { keys: ['Esc'], label: 'Close what is open' },
];

/** Computer players take their time, so everyone can see what they do. */
const BOT_WAIT = { betting: 1900, fixing: 750, racing: 1600, accusing: 1200, payout: 0, game_over: 0 } as const;
/** The Final goes on to the champion by itself if nobody asks for it: there is a lot to read first. */
const TO_CHAMPION_MS = 25_000;
/** The champion's pop-up makes room for the prizes. */
const CHAMPION_SHOWN_MS = 5500;
/** The crowd may roar twice a second, however fast everybody taps. */
const ROAR_EVERY_MS = 500;

// Which boards a move still fits on, when somebody else's arrived first.
const sameRace = (a: DerbyState, b: DerbyState) => a.seed === b.seed && a.race === b.race;
const samePhase = (a: DerbyState, b: DerbyState) => sameRace(a, b) && a.phase === b.phase;
const sameTurn = (a: DerbyState, b: DerbyState) =>
  samePhase(a, b) && a.flipSeq === b.flipSeq && a.flipper === b.flipper && a.peeking === b.peeking && a.buried === b.buried && a.draft.length === b.draft.length;
const FITS: Record<DerbyAction['type'], (before: DerbyState, now: DerbyState) => boolean> = {
  TAKE_SLIP: sameTurn, FLIP: sameTurn, PEEK: sameTurn, BURY: sameTurn,
  SNEAK: samePhase, TAKE_BACK: samePhase, READY: samePhase, NEXT_RACE: samePhase, AGAIN: samePhase,
  ACCUSE: sameRace, SET_PACE: () => true, STAND_IN: sameRace, BACK: () => true,
};

type Overlay = 'help' | 'keys' | 'log' | 'join' | 'leave' | 'missing';

export const FoamheadDerbyApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const isPhone = useIsPhone();
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)');
  const tvView = useTvView(GAME_ID, isPhone);
  const [state, setState] = useState<DerbyState | null>(null);
  const [hears, setHears] = useState(false);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [inspected, setInspected] = useState<MascotId | null>(null);
  const [peekBoard, setPeekBoard] = useState(false);
  const [closedScene, setClosedScene] = useState<string | null>(null);
  const [solo, setSolo] = useState<DerbySettings>({ bots: 4, races: TOTAL_RACES });
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference(GAME_ID);
  const tips = useFirstTimeTips(GAME_ID);

  const signalRef = useRef<(from: string, kind: string, what: string, count: number) => void>(() => {});
  const lan = useLanRoom<DerbyState>({
    gameType: GAME_ID,
    initialRoomCode,
    maxPlayers: MAX_PLAYERS,
    spectatorAutoJoin: tvView.openedAsScreen,
    setLocalState: setState,
    onStateSync: (synced, payload) => {
      if (synced) setState(synced);
      else if (payload.phase === 'lobby') setState(null);
    },
    onSignal: ({ from, kind, what, count }) => signalRef.current(from, kind, what, count),
    hearSignals: hears,
    coverForHost: true,
  });
  const inRoom = Boolean(lan.roomId);
  const role = tvView.roleIn(lan);
  // A player's own device in a room with a TV: the race is up there, not here.
  const beside = inRoom && role.sharedBoard && !role.isTv;
  useEffect(() => setHears(inRoom && !beside), [inRoom, beside]);
  useScreenAwake(inRoom || Boolean(state));

  const meId = role.isTv || !state ? null : inRoom ? lan.controlledPlayerId : 'p1';
  const me = state ? getPlayer(state, meId) ?? null : null;
  const lobby = lan.lobby && withoutGhosts(lan.lobby, lan.here, lan.clientId);
  const isHost = lobby?.hostClientId === lan.clientId;
  const canHost = !inRoom || isHost;
  const offline = inRoom && !lan.connected;
  const away = useAwaySeats(lan.here, lan.seatOwners);
  const sound = usePartySound(GAME_ID, role.isTv || (!inRoom && !isPhone));

  // ---- The crowd ----
  const { cheers, cheered, addCheer } = useCheers();
  const { holder, setHold, drop, wasHeld } = useDrumroll((size) => sound.play('drum', size));
  const [drums, setDrums] = useState(0);

  // ---- The race, as every screen plays it. Sound and buzzes follow the pictures. ----
  const pace = state?.brisk ? BRISK_PACE : SHOW_PACE;
  const onStep = (step: Step, flip: FlipRecord) => {
    drop();
    const { beat, stage } = step;
    if (!beside) {
      if (stage === 'rise') sound.play('whoosh');
      else if (stage === 'hold') {
        sound.play('drum', step.ms / 1000);
        if (isTense(step.runners)) sound.play('heart');
      } else if (stage === 'read') sound.play(flip.card.by ? 'bad' : 'reveal');
      else if (beat) {
        if (beat.kind === 'hop') sound.play('hop', Math.min(8, step.hop));
        else if (beat.kind === 'fall' || beat.kind === 'flop') sound.play('fall');
        else if (beat.kind === 'photo') sound.play('flash');
        else if (beat.kind === 'finish') { sound.play('cheer', 2.2); if (beat.after[beat.who[0]]?.place === 1) sound.play('win'); }
        else if (beat.kind === 'rise' || beat.kind === 'recover') sound.play('rise');
        else if (beat.kind === 'spin') sound.play('spin');
        else if (beat.kind === 'bonk') sound.play('bonk');
        else if (beat.kind === 'swap') sound.play('whoosh');
        else if (beat.kind === 'dud') sound.play('groan');
        else sound.play('toll');
      }
    }
    if (!me) return;
    if (stage === 'read' && flip.card.by === me.id) buzz([20, 60, 20, 60, 60]);
    const mine = beat?.who.find((id) => me.slips.some((s) => s.mascot === id));
    if (beat && mine) {
      if (beat.kind === 'hop') buzz(8);
      else if (beat.kind === 'fall' || beat.kind === 'bonk') buzz([70, 40, 90]);
      else if (beat.kind === 'finish') buzz(MASCOTS[mine].buzz);
    }
  };
  const view = useRacePlayback(state, pace, onStep, wasHeld, inRoom && lan.unsent);
  const busy = Boolean(view?.busy);
  const board = useQuietBoard(state, view);
  const [curtain, endOpening] = useOpening(state);
  const opening = cutscenesEnabled ? curtain : null;
  const [lineup, startNow] = useLineup(state);
  const closing = useClosing(state);
  const payout = usePayoutShow(state, Boolean(view && !view.busy && state?.phase === 'payout'));
  const crowning = useCrowning(state);
  const used = usedCards(view, board);
  const final = Boolean(state && isFinal(state) && state.totalRaces > 1);

  useEffect(() => {
    if (opening === null || beside) return;
    if (opening === 'final') { sound.play('rumble'); sound.play('cheer', 2); }
    else sound.play(opening === 'mascots' ? 'cheer' : 'reveal', 1.6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opening]);
  useEffect(() => {
    if (lineup === null || beside) return;
    if (lineup === 'title') { sound.play('drum', final ? 3.2 : 1.8); if (final) { sound.play('rumble'); sound.play('cheer', 2); } }
    else if (lineup === 'go') { sound.play('toll'); sound.play('cheer', 1.6); }
    else { sound.play('hop', 1 + MASCOT_IDS.indexOf(lineup)); sound.play('cheer', 0.8); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineup]);
  const told = payout?.step;
  useEffect(() => {
    if (!payout || !told || beside) return;
    if (told.kind === 'shots') sound.play('reveal');
    else if (told.kind === 'ask') sound.play('drum', 1.6);
    else if (told.kind === 'unseen') sound.play('groan');
    else if (told.kind === 'secret') sound.play(payout.result.sneaks.find((s) => s.card.id === told.cardId)?.caughtBy.length ? 'bonk' : 'reveal');
    else if (told.playerId) {
      const sum = winnings(payout.result, told.playerId);
      sound.play(sum > 0 ? 'coin' : 'loss');
      if (sum >= 15) sound.play('cheer', 1.4);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [told?.kind, told?.cardId, told?.playerId]);
  useEffect(() => {
    if (!state || state.phase !== 'game_over') return;
    if (crowning.crowned) {
      if (me && state.winners.includes(me.id)) buzz([60, 50, 60, 50, 200]);
      if (!beside) { sound.play('win'); sound.play('cheer', 3); }
    } else if (crowning.finalists) {
      if (me && crowning.finalists.includes(me.id)) buzz([40, 80, 40]);
      if (!beside) sound.play('drum', 4.2);
    } else if (!beside) sound.play(crowning.shown > 0 ? 'reveal' : 'heart', 2.4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crowning.shown, crowning.finalists !== null, crowning.crowned, state?.phase]);

  // "That didn't go through" is worth a glance, not a tap.
  const { error, setError } = lan;
  useEffect(() => {
    if (!error || !state) return;
    const timer = window.setTimeout(() => setError(null), 7000);
    return () => window.clearTimeout(timer);
  }, [error, setError, state]);

  // ---- What the other phones are doing ----
  const roared = useRef(0);
  const { tosses, toss, landed } = useTosses();
  signalRef.current = (from, kind, what, count) => {
    if (kind === 'start' && role.isTv && isHost && !state && lobby?.members[0]?.clientId === from) { startRoom(); return; }
    const player = state && getPlayer(state, Object.keys(lan.seatOwners).find((id) => lan.seatOwners[id] === from));
    if (!player) return;
    if (kind === 'hold') {
      if (state.flipper === player.id && state.phase === 'racing') setHold(player.id, what === 'on');
    } else if (kind === 'cheer' && MASCOT_IDS.includes(what as MascotId)) {
      addCheer(player.name, player.color, what as MascotId, count);
      if (Date.now() - roared.current > ROAR_EVERY_MS) {
        roared.current = Date.now();
        sound.play('cheer', 0.7);
      }
    } else if (kind === 'throw') {
      const at = state.players.findIndex((p) => p.id === what);
      if (at < 0 || what === player.id) return;
      toss(state.players.indexOf(player), at, count);
      sound.play('whoosh');
    } else if (kind === 'drum' && state.phase === 'game_over' && !crowning.crowned) {
      setDrums((n) => n + 1);
      sound.play('drum', Math.min(0.5, 0.12 + count * 0.06));
    }
  };
  // Quick taps travel together, so that eight players don't flood the room.
  const pending = useRef({ count: 0, timer: 0 });
  const sendTaps = (kind: string, what: string) => {
    const taps = pending.current;
    taps.count = Math.min(30, taps.count + 1);
    taps.timer ||= window.setTimeout(() => { lan.sendSignal(kind, what, taps.count); pending.current = { count: 0, timer: 0 }; }, 240);
  };
  const waitingCheer = useRef<{ mascot: MascotId; count: number; timer: number } | null>(null);
  const onCheer = (mascot: MascotId) => {
    if (!me) return;
    addCheer(me.name, me.color, mascot, 1);
    if (!inRoom) return;
    // Fast tapping goes out as one cheer with a count.
    const old = waitingCheer.current;
    if (old?.mascot === mascot) { old.count = Math.min(30, old.count + 1); return; }
    if (old) { window.clearTimeout(old.timer); lan.sendSignal('cheer', old.mascot, old.count); }
    const next = { mascot, count: 1, timer: 0 };
    next.timer = window.setTimeout(() => { waitingCheer.current = null; lan.sendSignal('cheer', next.mascot, next.count); }, 260);
    waitingCheer.current = next;
  };

  // ---- Moves ----
  const mutate = lan.mutateShared;
  const act = useCallback((action: DerbyAction, quiet = false) => {
    if (inRoom) mutate((cur) => applyDerby(cur, action), FITS[action.type], quiet);
    else setState((prev) => (prev ? applyDerby(prev, action) : prev));
  }, [inRoom, mutate]);
  const onHold = (on: boolean) => {
    if (!me) return;
    setHold(me.id, on);
    if (inRoom) lan.sendSignal('hold', on ? 'on' : 'off');
  };

  // ---- Computer players, and moving on after the Final ----
  const botDelay = inRoom
    ? aiRunnerDelay({
        clientId: lan.clientId, hostClientId: lan.lobby?.hostClientId ?? '',
        hostAsDisplay: Boolean(lan.lobby?.hostAsDisplay), seatOwners: lan.seatOwners, hostGone: lan.hostGone, here: lan.here,
      })
    : 0;
  // Computer players wait until everybody has seen what is on the big screen.
  const showing = busy || lineup !== null || closing || opening !== null;
  useEffect(() => {
    if (!state || showing || botDelay === null || state.phase === 'payout' || state.phase === 'game_over') return;
    const bot = waitingFor(state).map((id) => getPlayer(state, id)!).find((p) => p.isAi);
    if (!bot) return;
    const timer = window.setTimeout(() => {
      const action = chooseDerbyAction(state, bot.id);
      if (action) act(action, true);
    }, BOT_WAIT[state.phase] + botDelay);
    return () => window.clearTimeout(timer);
  }, [state, showing, botDelay, act]);
  const toChampion = Boolean(state && state.phase === 'payout' && isFinal(state) && payout?.done);
  useEffect(() => {
    if (!toChampion || botDelay === null) return;
    const timer = window.setTimeout(() => act({ type: 'NEXT_RACE' }, true), TO_CHAMPION_MS + botDelay);
    return () => window.clearTimeout(timer);
  }, [toChampion, botDelay, act]);

  // ---- Pop-up scenes ----
  // The TV crowns its champion on the whole screen, not in a pop-up.
  const sceneId = !state ? null
    : opening !== null ? `opening-${state.seed}-${state.race}`
    : lineup !== null ? `lineup-${state.seed}-${state.race}`
    : state.phase === 'game_over' && !role.isTv ? `champion-${state.seed}` : null;
  // On a phone without a TV the stage itself shows the line-up and the champion, in the place where the eyes already are.
  const scene = !beside && (!isPhone || role.isTv || opening !== null) && cutscenesEnabled && sceneId !== null && sceneId !== closedScene && overlay !== 'join';
  const closeScene = () => {
    setClosedScene(sceneId);
    setPeekBoard(false);
    if (opening !== null) endOpening();
    if (lineup !== null) startNow();
  };
  useEffect(() => { setPeekBoard(false); }, [sceneId]);
  useEffect(() => {
    if (!crowning.crowned || !sceneId) return;
    const timer = window.setTimeout(() => setClosedScene(sceneId), CHAMPION_SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [crowning.crowned, sceneId]);

  // ---- Rooms ----
  const settings = lan.lobby ? readSettings(lan.lobby) : solo;
  function startRoom() {
    if (!lobby) return;
    const members = lobby.members.slice(0, MAX_PLAYERS);
    const seats: DerbySeat[] = [
      ...members.map((m, i) => ({ name: m.name.trim() || `Player ${i + 1}`, isAi: false })),
      ...BOT_NAMES.slice(0, Math.min(settings.bots, MAX_PLAYERS - members.length)).map((name) => ({ name, isAi: true })),
    ];
    if (seats.length < MIN_PLAYERS) return;
    void lan.startGame(createDerby(seats, resolveGameSeed(''), settings.races), Object.fromEntries(members.map((m, i) => [`p${i + 1}`, m.clientId])));
  }
  /** They have left. The next match does not wait for them, and they can take over again at any time. */
  const absent = inRoom && state?.phase === 'game_over' ? state.players.filter((p) => p.sub || (!p.isAi && away.has(p.id))) : [];
  function rematch() {
    if (!state) return;
    const next = absent.reduce(
      (s, p) => applyDerby(s, { type: 'STAND_IN', playerId: p.id }),
      createDerby(state.players.map(({ name, isAi, sub }) => ({ name, isAi: isAi && !sub })), resolveGameSeed(''), state.totalRaces)
    );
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
  const setSettings = (next: Partial<DerbySettings>) => {
    if (lan.lobby) void lan.updateSettings({ ...readSettings(lan.lobby), ...next });
  };

  // ---- Keep the thing to do in view ----
  const phase = busy ? 'racing' : closing ? 'betting' : state?.phase;
  const myFlip = Boolean(state && me && !busy && lineup === null && state.phase === 'racing' && state.flipper === me.id);
  useEffect(() => { if (isPhone && phase) window.scrollTo({ top: 0 }); }, [isPhone, phase, state?.race]);
  useEffect(() => {
    if (!isPhone || !myFlip) return;
    const pad = document.querySelector('.fd-zone')?.getBoundingClientRect();
    const bar = document.querySelector('.fd-nowwrap')?.getBoundingClientRect();
    if (pad && (pad.top < (bar?.bottom ?? 0) - 6 || pad.bottom > window.innerHeight)) window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  }, [isPhone, myFlip, calm]);

  // ---- Keys ----
  const toggle = (id: Overlay) => setOverlay((o) => (o === id ? null : id));
  useBackToTurn(() => { setOverlay(null); setInspected(null); });
  const everywhere: Record<string, () => void> = {
    g: () => toggle('help'), l: () => toggle('log'), m: () => sound.setOn(!sound.on), '?': () => toggle('keys'),
  };
  useTvHotkeys(role.isTv && Boolean(state), () => toggle('join'), {
    ...everywhere,
    enter: () => { if (payout && !payout.done) payout.skip(); else if (payout) act({ type: 'NEXT_RACE' }); },
  });
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keysRef.current = (e) => {
    if (e.key === 'Escape' && (overlay || inspected)) { setOverlay(null); setInspected(null); return; }
    if (e.key === '?') { toggle('keys'); return; }
    if (overlay || inspected || document.querySelector('dialog[open], [aria-modal="true"]')) return;
    const key = e.key.toLowerCase();
    if (!state) { if (key === 'g') toggle('help'); return; }
    if (/^[1-9]$/.test(key)) document.querySelectorAll<HTMLButtonElement>(':is(.fd-take, .fd-hand > button, .fd-suspect):not(:disabled)')[Number(key) - 1]?.click();
    else if (key === 'enter' && !(e.target as HTMLElement)?.closest?.('button')) {
      if (payout && !payout.done && !beside) payout.skip();
      else document.querySelector<HTMLButtonElement>('.fd-panel :is(.fd-pad, .fd-confirm .is-go):not(:disabled)')?.click();
    } else if (key === 'k' && me) act({ type: 'PEEK', playerId: me.id });
    else if (key === 'b' && me) act({ type: 'BURY', playerId: me.id });
    else if (key === 'q' && inRoom) toggle('join');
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
    { id: 'log', label: 'Race log', icon: <ScrollText size={15} />, onClick: () => setOverlay('log'), disabled: !state },
    { id: 'sound', label: 'Sound', icon: sound.on ? <Volume2 size={15} /> : <VolumeX size={15} />, badge: sound.on ? 'ON' : 'OFF', keepOpen: true, onClick: () => sound.setOn(!sound.on) },
    ...(!role.isTv ? [{ id: 'tips', label: 'First-time tips', icon: <Lightbulb size={15} />, badge: tips.enabled ? 'ON' : 'OFF', keepOpen: true, onClick: () => tips.setEnabled(!tips.enabled) }] : []),
    ...(!beside ? [{ id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Film size={15} />, keepOpen: true, onClick: toggleCutscenes }] : []),
    ...(state && canHost ? [{ id: 'pace', label: 'Short pauses', icon: <Clock3 size={15} />, badge: state.brisk ? 'ON' : 'OFF', keepOpen: true, onClick: () => act({ type: 'SET_PACE', brisk: !state.brisk }) }] : []),
    ...(state && inRoom && state.phase !== 'game_over' ? [{ id: 'missing', label: 'Is somebody missing?', icon: <UserX size={15} />, onClick: () => setOverlay('missing') }] : []),
    ...(!isPhone ? [{ id: 'keys', label: 'Keyboard shortcuts', icon: <Keyboard size={15} />, onClick: () => setOverlay('keys') }] : []),
  ];
  const menu = (
    <GameMenu
      theme="arcade"
      // During a match in a room, the seed would tell a curious player every secret card.
      seed={!inRoom || state?.phase === 'game_over' ? state?.seed : null}
      lan={inRoom ? { roomId: lan.roomId, connected: lan.connected, clientsCount: lan.clientsCount, url: role.inviteUrl } : null}
      actions={actions}
      onNewGame={state ? () => setOverlay('leave') : inRoom ? () => void leave() : undefined}
      newGameLabel={inRoom && !(state && isHost) ? 'Leave room' : inRoom ? 'Stop or leave' : 'New game'}
      onBackHome={onBackHome}
    />
  );

  const tellCheats = Boolean(payout?.done);
  const seenLog = useMemo(() => {
    if (!state || !view) return [];
    return state.log.filter((l) => (l.flip === undefined || l.flip <= view.seenSeq)
      && (l.hold !== 'cheats' || l.race < state.race || state.phase === 'game_over' || tellCheats)
      && (l.hold !== 'champion' || crowning.crowned)).reverse();
  }, [state, view, tellCheats, crowning.crowned]);

  const standsIn = Boolean(me?.sub && state?.phase !== 'game_over');
  // The slip somebody has ready for their turn is still there after a reload.
  const [choice, setChoice] = useMatchMemory<Slip | null>(`bgh.${GAME_ID}.choice`, state ? `${state.seed}-${state.race}-${meId}` : '', null);
  const chosen = Boolean(choice && state && me && state.draft.includes(me.id) && openSlips(state).some((s) => (choice.mascot ? s.mascot === choice.mascot : s.id === choice.id)));
  const now: Now | null = !state || !view ? null : standsIn ? AWAY_NOW : nowFor({ state, view, meId, payout, lineup, opening, closing, chosen, crowning, beside });
  const stuckOn = state && !showing && state.phase !== 'game_over' ? `${state.seed}-${state.race}-${state.phase}-${state.flipSeq}-${waitingFor(state).join()}` : null;
  const waited = useSlowStep(stuckOn, 60_000);
  // Everybody waits for one player, and nobody has anything to do: nachos!
  const holdup = state && me && beside && stuckOn && !standsIn && waitingFor(state).length === 1 ? getPlayer(state, waitingFor(state)[0])! : null;
  const slowpoke = holdup && holdup.id !== meId ? holdup : null;
  const hungry = useSlowStep(slowpoke ? stuckOn : null, PATIENCE_MS);
  const seats = (state?.players ?? []).flatMap((p, i) => (p.isAi && !p.sub ? [] : [{ id: p.id, name: p.name, look: lookOf(p, i), taken: Boolean(lan.here?.includes(lan.seatOwners[p.id])) }]));
  const vote = useRematchVote({
    open: inRoom && crowning.crowned && state?.phase === 'game_over', people: state?.players.filter((p) => !p.isAi && !away.has(p.id)) ?? [],
    votes: state?.players.filter((p) => p.ready).map((p) => p.id) ?? [], newcomer: hasNewcomer(lan), delay: botDelay, start: rematch,
  });
  const stuck = state && !busy && lineup === null ? waitingFor(state).map((id) => getPlayer(state, id)!).filter((p) => !p.isAi && p.id !== meId) : [];
  const gone = stuck.filter((p) => away.has(p.id)).map((p) => p.name);
  const asleep = asleepText(gone) && !standsIn && (
    <button type="button" className="fd-btn is-quiet fd-asleep" onClick={() => setOverlay('missing')}><Moon size={18} aria-hidden="true" /> {asleepText(gone)}</button>
  );
  const overlays = (
    <TurnContext.Provider value={now?.mine && !standsIn && state?.phase !== 'game_over' ? now.title : null}>
      {overlay === 'help' && <FoamheadDerbyHelpCard onClose={() => setOverlay(null)} />}
      {overlay === 'keys' && <HotkeysGuideModal title={`${NAME} keys`} accentColor="#f7c531" shortcuts={HOTKEYS} onClose={() => setOverlay(null)} />}
      {inspected && <MascotCard id={inspected} state={state} runners={view?.runners ?? null} used={used} onClose={() => setInspected(null)} />}
      {overlay === 'log' && (
        <aside className="fd-log" role="dialog" aria-modal="false" aria-label="Race log">
          <header><h2>Race log</h2><button type="button" className="fd-btn is-square" onClick={() => setOverlay(null)} aria-label="Close race log"><X size={20} /></button></header>
          <TurnCall />
          <ol>{seenLog.map((l) => <li key={l.id} style={l.mascot ? { borderColor: MASCOTS[l.mascot].color } : undefined}><small>Race {l.race}</small>{l.text}</li>)}</ol>
        </aside>
      )}
      {overlay === 'join' && inRoom && !role.isTv && (
        <PartyDialog title="Join code" onClose={() => setOverlay(null)} maxWidth={640} className="fd-pop">
          <JackboxJoinCard gameType={GAME_ID} roomId={lan.roomId!} view={role.sharedBoard ? 'phone' : null} qrSize={170} title="Join from another device" />
        </PartyDialog>
      )}
      {overlay === 'leave' && <LeaveDialog roomId={lan.roomId} onLeave={() => void leave()} onReopen={reopen} onClose={() => setOverlay(null)} />}
      {overlay === 'missing' && state && (
        <MissingDialog
          seats={stuck.map((p) => ({ id: p.id, name: p.name, away: away.has(p.id) }))}
          mine={now?.mine && !standsIn}
          waited={waited}
          onStandIn={(ids) => ids.forEach((playerId) => act({ type: 'STAND_IN', playerId }))}
          onClose={() => setOverlay(null)}
        />
      )}
      {scene && state && (
        <DerbyScene
          key={sceneId} state={state} meId={meId} opening={opening} lineup={lineup} crowning={crowning} cheers={cheers} drums={drums} peekBoard={peekBoard}
          onTogglePeek={() => setPeekBoard((p) => !p)} onDisableCutscenes={() => setCutscenesEnabled(false)} onClose={closeScene}
        />
      )}
    </TurnContext.Provider>
  );

  // ---- Before the match ----
  if (inRoom && lobby && !state) {
    const { members } = lobby;
    const options = <DerbyOptions settings={settings} people={members.length} readOnly={!isHost} onChange={setSettings} />;
    if (role.isTv) {
      return (
        <div className="fd-root">
          <TvLobby
            gameType={GAME_ID} roomId={lan.roomId!} lobby={lobby} isHost={isHost} seats={MAX_PLAYERS}
            minPlayers={Math.max(1, MIN_PLAYERS - settings.bots)} error={lan.error} background={DERBY_ART.cover} accent="#f7c531"
            describe={(m, i) => ({ ...lookOf(m, i), detail: statusOf(m, lan.here) })}
            options={options} howTo={HOW_TO_PLAY} bots={settings.bots}
            onKick={(id) => void lan.kickMember(id)} onStart={startRoom} onLeave={() => void leave()}
          />
        </div>
      );
    }
    return (
      <div className="fd-root">
        <PartyLobby
          gameType={GAME_ID} gameName={NAME} roomId={lan.roomId!} lobby={lobby} clientId={lan.clientId} error={lan.error}
          minPlayers={MIN_PLAYERS} hostGone={lan.hostGone} bots={settings.bots} nameLength={12} howTo={HOW_TO_PLAY} options={options} practice={<PracticeButton />} lookOf={lookOf}
          onName={(name) => void lan.updateMember({ name })} onReady={(ready) => void lan.updateMember({ ready })}
          onKick={(id) => void lan.kickMember(id)} onStart={startRoom}
          onAskStart={lobby.hostAsDisplay ? () => lan.sendSignal('start') : undefined}
          onJoin={() => void lan.joinRoom(lan.roomId!, savedPlayerName())} onRules={() => setOverlay('help')} onLeave={() => void leave()}
        />
        {overlays}
      </div>
    );
  }
  if (!state || !view || !now) {
    return (
      <div className="fd-root">
        <PartySetup
          gameName={NAME} cover={DERBY_ART.cover} coverAlt="Four foam mascots, a sock, a cone, a donut and a cactus, racing through a stadium"
          tagline="Four foam mascots, one race, and everybody cheats. Bet on a winner, sneak a card into the deck, then flip and hold your breath."
          error={lan.error} initialCode={initialRoomCode ?? ''} looking={lan.looking} menu={menu} nameLength={12} howTo={HOW_TO_PLAY}
          tv={{
            text: `This screen becomes the stadium. Everyone scans a code and plays on their own phone. For ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`,
            button: 'Open the stadium here', onOpen: () => void tvView.openTvRoom((code) => lan.createLobby(code, 'Stadium', { bots: 0, races: TOTAL_RACES }, { hostAsDisplay: true })),
          }}
          onJoin={(code, name) => { tvView.clearView(); void lan.joinRoom(code, name); }}
          own={{
            text: 'Everyone watches the race on their own phone or computer. Good for playing over a video call.',
            onHost: (name) => { tvView.clearView(); void lan.createLobby(generateShortRoomCode(), name || 'Player 1', { bots: 0, races: TOTAL_RACES }); },
          }}
          solo={{
            title: 'Play the computer',
            options: <DerbyOptions settings={solo} people={1} minBots={MIN_PLAYERS - 1} onChange={(next) => setSolo((s) => ({ ...s, ...next }))} />,
            onPlay: (name, seed) => {
              tvView.clearView();
              setState(createDerby(
                [{ name: name.trim() || 'You', isAi: false }, ...BOT_NAMES.slice(0, solo.bots).map((bot) => ({ name: bot, isAi: true }))],
                resolveGameSeed(seed), solo.races
              ));
              window.scrollTo({ top: 0 });
            },
          }}
        >
          <PracticeButton />
        </PartySetup>
        {overlays}
      </div>
    );
  }

  // ---- The TV ----
  if (role.isTv) {
    return (
      <div className="fd-root" data-calm={calm || undefined}>
        <DerbyTv
          state={state} view={view} payout={payout} lineup={lineup} opening={opening} closing={closing} crowning={crowning} used={used} roomId={lan.roomId!} connected={lan.connected} menu={menu}
          holder={holder} cheers={cheers} cheered={cheered} drums={drums} away={away} showJoin={overlay === 'join'} onShowJoin={(open) => setOverlay(open ? 'join' : null)}
          onInspect={setInspected} onSkipPayout={() => payout?.skip()} onNextRace={isHost ? () => act({ type: 'NEXT_RACE' }) : undefined} gone={goneText(gone)} vote={vote} absent={absent.map((p) => p.name)} onRematch={isHost ? rematch : undefined} onReopen={reopen}
        />
        <NachoRain tosses={tosses} onSplat={() => sound.play('bonk')} onGone={landed} />
        {overlays}
      </div>
    );
  }

  const title = <div><strong>{me?.name ?? NAME}</strong><small>{final ? 'The Final' : `Race ${state.race} of ${state.totalRaces}`}</small></div>;

  const help = isPhone && <HelpButton onClick={() => setOverlay('help')} />;

  // ---- A phone that opens a running game ----
  if (!me) {
    return (
      <div className="fd-root">
        <header className="fd-topbar"><div className="fd-me">{title}</div>{help}{menu}</header>
        <SeatClaim seats={seats} onClaim={(id) => void lan.claimSeat(id, true)} />
        {overlays}
      </div>
    );
  }

  // ---- A player's own screen ----
  const racing = busy || state.phase === 'racing';
  const running = racing ? valueNow(me.slips, board!.runners, board!.facts, board!.flips, stakes(state)) : null;
  const backed = new Set(me.slips.flatMap((s) => (s.mascot ? [s.mascot] : [])));
  const stage = beside ? null
    : racing ? <RaceStage state={state} view={view} size={isPhone ? 'phone' : 'desk'} lineup={lineup} holder={holder} cheers={cheers} cheered={cheered} mine={backed} meId={meId} onInspect={setInspected} />
    : state.phase === 'fixing' && !isPhone && !closing ? <><EnvelopeBoard state={state} meId={meId} /><WhoBetWhat state={state} meId={me.id} /></>
    : state.phase === 'accusing' && !isPhone ? <SecretBoard state={state} meId={meId} />
    : state.phase === 'payout' && payout ? <PayoutShow state={state} payout={payout} meId={meId} onSkip={payout.skip} />
    : null;
  // Beside a TV the phone keeps quiet until the TV has named the champion.
  const over = state.phase === 'game_over' && (!beside || crowning.crowned) && (
    <ChampionBoard state={state} meId={meId} crowning={crowning}>
      <PlayAgain
        vote={inRoom ? vote : null} voted={me.ready && !me.sub} canStart={isHost}
        onVote={() => act({ type: 'AGAIN', playerId: me.id })} onStart={rematch} onReopen={reopen}
      />
    </ChampionBoard>
  );
  const nowBar = (
    <div className="fd-nowwrap">
      {offline
        ? <NowBar mine={false} {...offlineNow(lan.unsent, true)} silent />
        : (
          <NowBar
            mine={now.mine} look={now.look} title={now.title} text={now.text} beat={`${state.phase}-${state.draft.length}-${state.flipSeq}-${lineup ?? opening ?? ''}`}
            action={slowpoke && <NachoButton name={slowpoke.name} ready={hungry} onThrow={() => sendTaps('throw', slowpoke.id)} />}
          />
        )}
    </div>
  );
  return (
    <div className="fd-root fd-table" data-layout={isPhone ? 'phone' : 'desk'} data-beside={beside || undefined} data-calm={calm || undefined}>
      <header className="fd-topbar">
        <div className="fd-me"><PlayerDot player={me} />{title}</div>
        <span className="fd-cash" aria-label="Your money">
          <img src={DERBY_ART.coin} alt="" /><b>{cashText(state, me, view, payout, crowning.crowned)}</b>
          {typeof running === 'number' && <small data-good={running > 0 || undefined}>{signedMoney(running)} now</small>}
        </span>
        {!beside && (
          <button type="button" className="fd-btn is-square is-quiet" onClick={() => sound.setOn(!sound.on)} aria-pressed={sound.on} aria-label={sound.on ? 'Sound is on' : 'Sound is off'}>
            {sound.on ? <Volume2 size={20} /> : <VolumeX size={20} />}
          </button>
        )}
        {help}{menu}
      </header>
      {lan.error && <p className="fd-error" role="alert">{lan.error}</p>}
      {isPhone && nowBar}
      <main className="fd-main" data-phase={phase}>
        {(stage || (over && !isPhone)) && <div className="fd-left">{stage ?? over}{racing && !isPhone && !beside && <OddsBoard state={state} view={view} used={used} />}</div>}
        <div className="fd-right">
          {!isPhone && nowBar}
          {!over && !now.mine && asleep}
          {over ? isPhone && over : standsIn ? (
            <BackAgain onBack={() => act({ type: 'BACK', playerId: me.id })}>The computer has bet, flipped and cheated in your place, so that the others could go on.</BackAgain>
          ) : (
            <PlayerPanel
              state={state} view={view} me={me} payout={payout} board={board!} lineup={lineup} closing={closing} phone={isPhone} tv={beside} offline={offline} tips={tips}
              choice={choice} onChoose={setChoice} cheered={cheered}
              onAction={act} onHold={onHold} onCheer={onCheer} onDrum={() => sendTaps('drum', 'hit')} onInspect={setInspected}
            />
          )}
          {/* Not above the buttons somebody is about to tap. */}
          {!over && now.mine && asleep}
          {!isPhone && (
            <ol className="fd-players" aria-label="Players">
              {state.players.map((p) => (
                <li key={p.id} data-active={(!busy && waitingFor(state).includes(p.id)) || undefined}>
                  <PlayerDot player={p} /><strong>{p.id === meId ? 'You' : p.name}{p.sub && <span role="img" aria-label="the computer plays for them"> 🤖</span>}</strong><b>{cashText(state, p, view, payout, crowning.crowned)}</b>
                </li>
              ))}
            </ol>
          )}
        </div>
      </main>
      {overlays}
    </div>
  );
};
