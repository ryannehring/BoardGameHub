import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Flag, Keyboard, Maximize, Minus, Plus, ScrollText, Sparkles, UserPlus, X, ZoomIn } from 'lucide-react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, TurnLine, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import { holdTaps } from '../../hub/taps';
import { useAwaySeats } from '../../hub/useAwaySeats';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useMediaQuery } from '../../hub/useViewport';
import { listNames } from '../../hub/words';
import { chooseAiAction, playComputerStep } from './ai';
import { HANSA_ASSETS } from './assets';
import { CITY_BY_ID, ROUTES, TARGET_COMPLETED_CITIES } from './data';
import { applyAction, getActingPlayerId, getLargestConnectedNetwork, getPlayerById, markersLeft } from './engine';
import { HANSA_GUIDE } from './guide';
import { pieceImage } from './HansaBoard';
import { HansaDesk } from './HansaDesk';
import { CityDialog, ClaimDialog, EndDialog, IncomeDialog, LogDialog, MarkerDialog, PushDialog, Sheet, SkillDialog, SwapDialog, waysToPay, type Payment } from './HansaDialogs';
import { HansaDock, HansaPlayers, PieceChoice } from './HansaDock';
import { HansaRules } from './HansaHelpCard';
import { HansaMap, type MapFocus, type MapHandle } from './HansaMap';
import { CLOSE_WIDTH, frame, houseKey, mapShape, neighbor, NO_TARGETS, pushFrame, pushPrice, roadFrame, targetsFor, type House, type MapHit, type Mode, type Spot } from './map';
import { askText, claimWarning, endNear, finalRows, fullRoads, markerReason, newsFor, nowText, sceneText, tieText, whyNot } from './tell';
import type { BonusMarker, HansaAction, HansaCutsceneEvent, HansaState, MovePieceStep, PieceType } from './types';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2', '3', '4', '5'], label: 'Place, push out, move, income, claim' },
  { keys: ['C'], label: 'Place a cube or a disc' },
  { keys: ['←', '↑', '→', '↓'], label: 'Go from house to house' },
  { keys: ['Enter'], label: 'Yes, there' },
  { keys: ['E'], label: 'End your turn' },
  { keys: ['D'], label: 'Your desk' },
  { keys: ['N'], label: 'Show your connected offices on the map' },
  { keys: ['+', '-', '0'], label: 'Make the map larger or smaller, or show all of it' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['P'], label: 'Look at the map while a window is open' },
  { keys: ['Esc'], label: 'Close, or choose again' },
  { keys: ['?'], label: 'This list' },
];
const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Each line stays long enough to be read. */
const SETUP_LINE_MS = 1300;
const SETUP_WAVES = [
  { id: 'map', label: 'The map is laid out', delayMs: 0 },
  { id: 'markers', label: 'Three golden markers lie beside the roads', delayMs: SETUP_LINE_MS },
  { id: 'pieces', label: 'Everybody gets cubes and a disc', delayMs: 2 * SETUP_LINE_MS },
];

/** For each step of a computer player: long enough for a piece to travel, and for the eye to go with it. */
const COMPUTER_STEP_MS = 1800;
/** The pieces arrive first, and then the pop-up tells about it. */
const SCENE_AFTER_MS = 1200;
const sceneMs = ({ kind }: HansaCutsceneEvent): number => (kind === 'displaced' ? 4300 : kind === 'route-claimed' ? 5200 : 7200);
const HINT_MS = 4000;
const START_TEXT = 'Fill roads, open offices, and get better skills. The most points win.';
/** Whoever has just moved on a shared device sees what came of it. */
const SEE_RESULT_MS = 2600;
/** Places further apart than this are seen on the whole map. */
const FAR_APART = { width: 760, height: 620 };

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

/** Several people share a device: whoever has moved keeps the table for a moment. */
function useHolder(next: string | null): string | null {
  const [holder, setHolder] = useState(next);
  useEffect(() => {
    if (next === null || next === holder) return;
    const timer = window.setTimeout(() => setHolder(next), SEE_RESULT_MS);
    return () => window.clearTimeout(timer);
  }, [next, holder]);
  return holder;
}

/** Changes with everything that somebody decides, and never comes back: a claim can also bring a new action. */
function stepOf({ turnNumber, activePlayerIndex, actionsRemaining, pendingPrompt: prompt, players, lastCutscene }: HansaState): string {
  const waiting = prompt?.kind === 'displace-relocate' ? prompt.remainingPieces.length : prompt?.kind === 'place-replacement-bonus' ? prompt.markersToPlace.length : 0;
  return [turnNumber, activePlayerIndex, actionsRemaining, prompt?.kind, waiting, players[activePlayerIndex].bonusMarkers.filter((m) => m.used).length, lastCutscene?.id].join();
}

/** Where a newcomer begins: the first tip tells about it. */
const FIRST_CITY = 'gottingen';
const firstRoad = ({ routeSpaces }: HansaState): string | undefined => (
  ROUTES.find(({ id, from, to }) => (from === FIRST_CITY || to === FIRST_CITY) && routeSpaces[id].every((piece) => !piece))?.id
);

/** Where a turn begins: at a road that can be claimed, or at the first good move, for whoever does not know where to begin. */
function goodRoad(state: HansaState, playerId: string): string | null {
  const full = fullRoads(state, playerId);
  try {
    const action = chooseAiAction({ ...state, pendingPrompt: null, activePlayerIndex: state.players.findIndex((p) => p.id === playerId), actionsRemaining: Math.max(1, state.actionsRemaining) });
    const good = 'routeId' in action ? action.routeId : null;
    return full.length === 0 || full.includes(good ?? '') ? good : full[0];
  } catch {
    return full[0] ?? null;
  }
}

/** A window that belongs to the choice of this moment. */
type Asking =
  | { kind: 'income' | 'end' | 'nothing' }
  | { kind: 'push'; house: House }
  | { kind: 'claim'; routeId: string }
  | { kind: 'skill'; marker: BonusMarker }
  | { kind: 'swap'; cityId: string };

/** A window to look something up. */
type Open = { kind: 'log' | 'rules' | 'keys' | 'end' } | { kind: 'desk'; playerId: string } | { kind: 'city'; cityId: string } | { kind: 'marker'; routeId: string };

const NO_MOVES: readonly MovePieceStep[] = [];

interface HansaTableProps {
  state: HansaState;
  lan: ReturnType<typeof useLanRoom<HansaState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const HansaTable: React.FC<HansaTableProps> = ({ state, lan, onNewGame, onBackHome, onSit }) => {
  const isPhone = useIsPhone();
  /** Room for your desk beside the map. */
  const wide = useMediaQuery('(min-width: 1200px) and (min-height: 640px)');
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('hansa-teutonica');
  const tips = useFirstTimeTips('hansa-teutonica');
  const { players, seed, pendingPrompt: prompt } = state;
  const playing = state.phase === 'playing';

  // ---- Who is at this device ----
  const acting = playing ? getPlayerById(state, getActingPlayerId(state)) : null;
  const online = Boolean(lan.roomId);
  const people = players.filter((p) => !p.ai || p.standIn);
  const shared = !online && people.length > 1;
  const holder = useHolder(shared && acting && !acting.ai ? acting.id : null);
  const meId = online ? lan.controlledPlayerId : (shared && holder) || (people[0]?.id ?? null);
  const me = players.find((p) => p.id === meId) ?? null;
  const mine = me !== null && acting === me && !me.ai;
  /** "You" is only clear on a device of one's own. */
  const youId = shared ? null : meId;
  useTableTurn({ mine, online, name: 'Hansa Teutonica' });
  // The buttons come and go with the moves of the others, perhaps right under a finger.
  useLayoutEffect(() => holdTaps(), [mine, meId]);
  /** An ordinary action, and not an answer to something. */
  const myTurn = mine && !prompt;

  // ---- What is chosen on this screen ----
  const step = stepOf(state);
  const [mode, setMode] = useChoice<Mode>(step, 'place');
  const [piece, setPiece] = useChoice<PieceType>(step, me && me.supplyTraders === 0 && me.supplyMerchants > 0 ? 'merchant' : 'trader');
  const [marker, setMarker] = useChoice<BonusMarker | null>(step, null);
  const [picked, setPicked] = useChoice<MapHit | null>(step, null);
  const [held, setHeld] = useChoice<House | null>(step, null);
  const [moves, setMoves] = useChoice(step, NO_MOVES);
  const [asking, setAsking] = useChoice<Asking | null>(step, null);
  const [looking, setLooking] = useChoice(step, false);
  const [hint, setHint] = useChoice<{ text: string } | null>(step, null);
  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => setHint(null), HINT_MS);
    return () => window.clearTimeout(timer);
  }, [hint]);
  const changeMode = (next: Mode, by: BonusMarker | null = null) => {
    setMode(next);
    setMarker(by);
    setPicked(null);
    setHeld(null);
    setMoves(NO_MOVES);
    setHint(null);
  };
  const [open, setOpen] = useState<Open | null>(null);
  const [networkOf, setNetworkOf] = useState<string | null>(null);
  const [peeking, setPeeking] = useState(false);

  const picking = useMemo(() => ({ mode, held, moves }), [mode, held, moves]);
  const targets = useMemo(() => (mine ? targetsFor(state, picking) : NO_TARGETS), [mine, state, picking]);
  const ghost = useMemo(() => {
    if (!mine || mode === 'move' || mode === 'rivals' || picked?.kind !== 'house' || state.routeSpaces[picked.routeId][picked.slotIndex]) return null;
    return { type: prompt?.kind === 'displace-relocate' ? prompt.remainingPieces[0] : piece, color: me.colorId };
  }, [mine, mode, picked, piece, prompt]);

  /** Nobody has moved yet: the table is laid out in front of everybody. */
  const fresh = state.log.length === 1;
  const setupAnim = useSetupChoreography({ matchKey: String(seed), waves: SETUP_WAVES, enabled: fresh, settleDurationMs: SETUP_LINE_MS });
  /** Then it is told who starts, and only then the game goes on. */
  const starts = players[0].id === youId ? 'You start!' : `${players[0].name} starts!`;
  const [started, setStarted] = useState(!fresh);
  useEffect(() => {
    if (started || setupAnim.isAnimating) return;
    const timer = window.setTimeout(() => setStarted(true), 1200 + readingMs(`${starts} ${START_TEXT}`));
    return () => window.clearTimeout(timer);
  }, [started, setupAnim.isAnimating]);

  // ---- Moves ----
  const act = (action: HansaAction) => {
    try {
      applyAction(state, action);
    } catch (error) {
      setHint({ text: (error as Error).message });
      return;
    }
    lan.mutateShared(
      // The turn may be over by the time this arrives: then it must not move for somebody else.
      (now) => (now.phase === 'playing' && getActingPlayerId(now) === meId && !getPlayerById(now, meId).ai ? applyAction(now, action) : now),
      (then, now) => stepOf(then) === stepOf(now),
    );
  };
  const by = { playerId: meId ?? '' };
  const claim = (routeId: string) => {
    if (claimWarning(state, by.playerId, routeId, youId)) setAsking({ kind: 'claim', routeId });
    else act({ type: 'claim-route', ...by, routeId });
  };
  const push = (house: House, way: Payment) => act({ type: 'displace-tradesman', ...by, ...house, ...way });
  /** Yes, this house or this road. */
  const confirm = (hit: MapHit, asked: boolean) => {
    if (hit.kind === 'road') {
      if (prompt) act({ type: 'resolve-place-bonus', ...by, routeId: hit.routeId });
      else claim(hit.routeId);
    } else if (hit.kind === 'house') {
      const house = { routeId: hit.routeId, slotIndex: hit.slotIndex };
      const there = state.routeSpaces[house.routeId][house.slotIndex];
      if (prompt) act({ type: 'resolve-displace-relocate', ...by, ...house });
      else if (there && me) {
        const ways = waysToPay(me, pushPrice(there));
        if (asked && ways.length === 1) push(house, ways[0]);
        else setAsking({ kind: 'push', house });
      } else act({ type: 'place-tradesman', ...by, ...house, pieceType: piece });
    }
  };
  /** Moving: a piece is picked up, and then it gets a new house. A second tap puts it back. */
  const carry = (house: House) => {
    const key = houseKey(house);
    const moved = moves.find((m) => houseKey({ routeId: m.toRouteId, slotIndex: m.toSlotIndex }) === key);
    if (held && key !== houseKey(held)) setMoves([...moves, { fromRouteId: held.routeId, fromSlotIndex: held.slotIndex, toRouteId: house.routeId, toSlotIndex: house.slotIndex }]);
    else if (!held && moved) setMoves(moves.filter((m) => m !== moved));
    setHeld(held || moved ? null : house);
  };
  const finishMoves = () => {
    if (mode === 'move') act({ type: 'move-tradesmen', ...by, moves: [...moves] });
    else if (marker) act({ type: 'use-bonus-marker', ...by, markerId: marker.id, opponentMoves: [...moves] });
  };
  const onHit = (hit: MapHit, legal: boolean, finger: boolean) => {
    if (hit.kind === 'end') setOpen({ kind: 'end' });
    else if (hit.kind === 'marker') setOpen({ kind: 'marker', routeId: hit.routeId });
    else if (hit.kind === 'city') {
      if (legal) setAsking({ kind: 'swap', cityId: hit.cityId });
      else setOpen({ kind: 'city', cityId: hit.cityId });
    } else if (!legal) {
      if (mine && hit.kind === 'house' && prompt?.kind !== 'claim-route-reward') setHint({ text: whyNot(state, me.id, hit, mode) });
    } else if (!prompt && hit.kind === 'house' && (mode === 'move' || mode === 'rivals')) carry(hit);
    else if (finger || (hit.kind === 'road' && !hit.button)) setPicked(hit);
    else confirm(hit, false);
  };
  const onAction = (id: Mode | 'income' | 'end') => {
    if (id === 'income') setAsking({ kind: 'income' });
    else if (id === 'end') {
      if (state.actionsRemaining > 0) setAsking({ kind: 'end' });
      else act({ type: 'end-turn', ...by });
    } else {
      changeMode(id);
      const full = id === 'claim' && me ? fullRoads(state, me.id) : [];
      if (full.length === 1) setPicked({ kind: 'road', routeId: full[0] });
    }
  };
  const playMarker = (used: BonusMarker) => {
    setOpen(null);
    if (used.kind === 'develop') setAsking({ kind: 'skill', marker: used });
    else if (used.kind === 'exchange-offices' || used.kind === 'move-3') {
      const next = used.kind === 'move-3' ? 'rivals' : 'swap';
      const { houses, cities } = targetsFor(state, { mode: next, held: null, moves: [] });
      if (houses.size + cities.size) changeMode(next, used);
      else setHint({ text: next === 'swap' ? 'You have no office next to one of somebody else.' : 'Nobody else has a piece on the roads.' });
    } else act({ type: 'use-bonus-marker', ...by, markerId: used.id });
  };

  // ---- Pop-ups about something special. A page that has just been opened starts with the next one. ----
  const event = state.lastCutscene;
  const [seenEvent, setSeenEvent] = useMatchMemory('hansa-teutonica.seenEvent', seed, event?.id ?? 0);
  const [dueEvent, setDueEvent] = useState(0);
  const isNews = Boolean(event && cutscenesEnabled && playing && event.id > seenEvent);
  const reading = open !== null || asking !== null;
  useEffect(() => {
    if (!isNews) return;
    const timer = window.setTimeout(() => setDueEvent(event!.id), SCENE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [isNews, event?.id]);
  const scene = isNews && event!.id === dueEvent && !reading ? event : null;
  const sceneWords = scene && sceneText(scene, state, youId);
  const closeScene = () => {
    setPeeking(false);
    setSeenEvent(dueEvent);
  };
  const choosing = mine && prompt?.kind === 'claim-route-reward' && !looking && !scene;
  const covered = Boolean((scene && !peeking) || reading || choosing);

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const { mutateShared, runsComputers } = lan;
  const computerMoves = Boolean(acting?.ai) && runsComputers && started && (online || (!covered && !isNews));
  const justShown = online && event && event.logId === state.logCounter;
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (now.phase === 'playing' && getPlayerById(now, getActingPlayerId(now)).ai ? playComputerStep(now) : now), undefined, true);
    }, justShown ? SCENE_AFTER_MS + sceneMs(event) + 300 : COMPUTER_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, mutateShared]);

  /** The final count has been told on this device. */
  const [counted, setCounted] = useMatchMemory('hansa-teutonica.counted', seed, false);

  // ---- Where the map of a phone goes ----
  const turnKey = `${mine ? `${state.turnNumber} ${state.activePlayerIndex}` : 'waiting'} ${meId}`;
  const [moved, setMoved] = useState(false);
  useEffect(() => { if (mine) setMoved(true); }, [mine]);
  const beginner = state.turnNumber === 1 && tips.isNew('turn');
  const road = useMemo(() => (isPhone && ((me && ((beginner && firstRoad(state)) || goodRoad(state, me.id))) || state.lastCutscene?.routeId)) || null, [turnKey, isPhone]);
  const map = useRef<MapHandle>(null);
  const [whole, setWhole] = useState(false);
  const focus = ((): MapFocus | null => {
    if (!playing) return counted ? { key: 'over', box: null } : null;
    const shape = mapShape(state.mapVariant);
    const pickedRoad = picked?.kind === 'house' || picked?.kind === 'road' ? picked.routeId : null;
    const among = (name: string, spots: readonly Spot[], stay: boolean): MapFocus | null => {
      if (pickedRoad) return { key: `${name} ${step} ${pickedRoad}`, box: roadFrame(shape, [pickedRoad], CLOSE_WIDTH), closer: true };
      if (spots.length === 0) return null;
      const box = frame(spots, 70, CLOSE_WIDTH);
      return { key: `${name} ${step}`, box: box.width > FAR_APART.width || box.height > FAR_APART.height ? null : box, stay: stay ? spots : undefined };
    };
    if (mine && prompt?.kind === 'displace-relocate') {
      const roads = prompt.allowedRouteIds;
      return { key: `push ${step}`, box: pushFrame(shape, prompt.originRouteId, roads), stay: prompt.pushedWaits === false ? roads.flatMap((id) => shape.roads[id].houses) : undefined };
    }
    if (mine && prompt) return prompt.kind === 'place-replacement-bonus' ? among('marker', [...targets.roads.keys()].map((id) => shape.roads[id].ticket), false) : null;
    if (mine && mode === 'claim') {
      const full = fullRoads(state, me.id);
      if (full.length > 1) return among('claim', full.flatMap((id) => [...shape.roads[id].houses, shape.roads[id].pill]), false);
      return { key: `claim ${step}`, box: roadFrame(shape, full, CLOSE_WIDTH) };
    }
    if (mine && mode === 'swap') return among('swap', [...targets.cities].map((id) => CITY_BY_ID[id]), true);
    if (mine && (mode === 'push' || mode === 'rivals') && !held) {
      return among(mode, [...targets.houses.keys()].map((key) => shape.roads[key.split(':')[0]].houses[Number(key.split(':')[1])]), true);
    }
    // Whoever waits looks at what the others do.
    return road && (mine || !moved) ? { key: turnKey, box: roadFrame(shape, [road], CLOSE_WIDTH), polite: mine } : null;
  })();

  // ---- The big moments ----
  const [begun, setBegun] = useMatchMemory('hansa-teutonica.begun', seed, !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  const near = endNear(state, youId);

  // ---- Keyboard ----
  const showNetwork = (id: string) => setNetworkOf(networkOf === id ? null : id);
  const back = (): boolean => {
    if (picked) setPicked(null);
    else if (held) setHeld(null);
    else if (moves.length) setMoves(NO_MOVES);
    else if (mode !== 'place') changeMode('place');
    else if (networkOf) setNetworkOf(null);
    else return false;
    return true;
  };
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'p' && mine && prompt?.kind === 'claim-route-reward' && !scene && !reading) return setLooking(!looking);
      // Pop-ups and dialogs of the hub have their own keys.
      if (scene || document.querySelector('dialog[open], [aria-modal="true"]') || (!playing && !counted)) return;
      if (key === '?') return setOpen({ kind: 'keys' });
      if (key === 'g') return setOpen({ kind: 'rules' });
      if (key === 'l') return setOpen({ kind: 'log' });
      if (key === 'd' && me) return setOpen({ kind: 'desk', playerId: me.id });
      if (key === 'n' && me) return showNetwork(me.id);
      if (key === 'escape') {
        if (back()) e.preventDefault();
        return;
      }
      if (!mine) return;
      const arrow = ARROWS[e.key];
      if (arrow && (targets.houses.size || targets.roads.size || targets.cities.size)) {
        e.preventDefault();
        setPicked(neighbor(state, targets, picked, arrow));
      } else if (key === 'enter') {
        if (e.target instanceof Element && e.target.closest('button, a, summary')) return;
        if (picked?.kind === 'house' && !prompt && (mode === 'move' || mode === 'rivals')) carry(picked);
        else if (picked?.kind === 'city') setAsking({ kind: 'swap', cityId: picked.cityId });
        else if (picked) confirm(picked, true);
        else if (moves.length) finishMoves();
      } else if (myTurn) {
        const id = key === 'e' ? 'end' : (['place', 'push', 'move', 'income', 'claim'] as const)[Number(key) - 1];
        const button = id && document.querySelector<HTMLButtonElement>(`.ht-actions > [data-id="${id}"]`);
        if (button && !button.disabled) button.click();
        else if (key === 'c' && me.supplyTraders && me.supplyMerchants) setPiece(piece === 'trader' ? 'merchant' : 'trader');
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // ---- The parts of the table ----
  const news = newsFor(state, meId, youId);
  const turnNews = meId === null ? (news[0] ?? null) : news;
  const free = mine && prompt?.kind === 'displace-relocate' && prompt.pushedWaits === false;
  /** Buttons stand beside the line, and a phone needs the room for them. */
  const narrow = isPhone && ((myTurn && mode !== 'place') || free || (mine && looking));
  const last = lan.error ?? hint?.text ?? (counted || narrow ? null : (mine && markerReason(state)) || turnNews);
  const ask = mine && picked && !(mode === 'move' || mode === 'rivals') ? askText(state, picked, piece, youId) : null;
  const now = ask && picked ? (
    <div className="ht-ask tc-theme" data-theme="burgundy" role="group" aria-label={ask.title}>
      <p><b>{ask.title}</b> {ask.text}</p>
      {isPhone && myTurn && ghost && me.supplyTraders > 0 && me.supplyMerchants > 0 && <PieceChoice me={me} piece={piece} onPiece={setPiece} />}
      <button type="button" className="ht-icon-btn" onClick={() => setPicked(null)} aria-label="Choose something else"><X size={22} /></button>
      <button type="button" className="ht-go" onClick={() => confirm(picked, true)}>{ask.yes}</button>
    </div>
  ) : (
    <div className="ht-line">
      <TurnLine theme="burgundy" mine={mine} last={last}>
        {nowText({ state, meId, mine, shared, mode, piece, holding: held !== null, moved: moves.length, counted })}
      </TurnLine>
      {myTurn && mode !== 'place' && <button type="button" className="ht-icon-btn" onClick={() => changeMode('place')} aria-label="Do something else"><X size={22} /></button>}
      {myTurn && moves.length > 0 && !held && <button type="button" className="ht-go" onClick={finishMoves}>Done</button>}
      {free && <button type="button" className="ht-btn" onClick={() => act({ type: 'decline-free-pieces', ...by })}>No, thanks</button>}
      {mine && looking && <button type="button" className="ht-go" onClick={() => setLooking(false)}>Choose</button>}
    </div>
  );
  const tip = !mine || covered || !started || ask ? null
    : prompt?.kind === 'displace-relocate' && tips.isNew('pushed') ? { id: 'pushed', title: 'Good for you', text: 'Whoever pushes you out pays for it, and you get more pieces on the map for free.' }
    : myTurn && targets.roads.size > 0 && tips.isNew('claim') ? { id: 'claim', title: 'Your first full road', text: 'Tap “Claim”. You see what it brings before it counts.' }
    : myTurn && beginner ? { id: 'turn', title: 'Where to begin?', text: 'Start on a road at Göttingen to earn a third action every turn.' }
    : null;
  const sizes = (
    <div className="ht-zoom">
      <button type="button" className="ht-icon-btn" onClick={() => map.current?.zoom(1.3)} aria-label="Larger map" title="Larger map (+)"><Plus size={20} /></button>
      <button type="button" className="ht-icon-btn" onClick={() => map.current?.zoom(0.77)} aria-label="Smaller map" title="Smaller map (−)"><Minus size={20} /></button>
      <button type="button" className="ht-icon-btn" onClick={() => map.current?.show(true)} aria-label="Show the whole map" title="Show the whole map (0)"><Maximize size={18} /></button>
    </div>
  );
  const tipBox = tip && (
    <div className="ht-tip tc-theme" data-theme="burgundy">
      <CoachTip key={tip.id} tips={tips} id={tip.id} title={tip.title}>{tip.text}</CoachTip>
    </div>
  );
  const pointsAt = tip?.id === 'turn' ? FIRST_CITY : null;
  /** Cities to look at. */
  const network = useMemo(() => (networkOf ? new Set(getLargestConnectedNetwork(state, networkOf).cityIds) : pointsAt ? new Set([pointsAt]) : null), [networkOf, pointsAt, state]);
  const deskOf = open?.kind === 'desk' ? getPlayerById(state, open.playerId) : null;
  const desk = (player: typeof players[number], long: boolean) => (
    <HansaDesk
      state={state} player={player} long={long} onUse={player === me && myTurn ? playMarker : undefined}
      networkShown={networkOf === player.id} onNetwork={() => { showNetwork(player.id); setOpen(null); }}
    />
  );
  const left = markersLeft(state);
  const away = useAwaySeats(lan.here, lan.seatOwners);
  const again = lan.lobby?.again ?? [];
  const rematchPeople = online && !playing ? players.filter((p) => lan.seatOwners[p.id] && !away.has(p.id)) : [];
  const rematchAsked = online && !playing && again.includes(lan.clientId);
  const rematchReady = rematchPeople.filter((p) => again.includes(lan.seatOwners[p.id]) && lan.seatOwners[p.id] !== lan.clientId).map((p) => p.name);
  const rematchWait = rematchPeople.filter((p) => !again.includes(lan.seatOwners[p.id])).map((p) => p.name);
  const isRoomHost = online && lan.lobby?.hostClientId === lan.clientId;
  const rematchNote = online && !playing && state.finalScores && (rematchReady.length > 0 || (rematchAsked && rematchWait.length > 0)) ? (
    <div className="ht-rematch" role="status">
      {!rematchAsked ? (
        <>
          <span>{listNames(rematchReady)} {rematchReady.length === 1 ? 'wants' : 'want'} to play again.</span>
          {meId !== null && <button type="button" className="ht-go" onClick={() => void lan.playAgain()}>Play again</button>}
        </>
      ) : (
        <>
          <span>Waiting for {listNames(rematchWait)}</span>
          {isRoomHost && <button type="button" className="ht-btn" onClick={() => void lan.reopenLobby()}>Go on without waiting</button>}
        </>
      )}
    </div>
  ) : null;

  return (
    <div className="ht-shell" style={{ backgroundImage: `linear-gradient(180deg, rgba(20,11,8,0.55), rgba(16,9,7,0.78)), url(${HANSA_ASSETS.playmat})` }}>
      <AwayNote
        // Without a signal, a phone would say this about itself.
        lan={lan} seats={players} waitingFor={mine ? null : acting?.id ?? null}
        onStandIn={(playerId, on) => mutateShared((table) => applyAction(table, { type: 'stand-in', playerId, on }), () => true, true)}
      />
      <div className="ht-table">
        <header className="ht-bar">
          <button type="button" className="ht-end" data-near={near !== null || undefined} onClick={() => setOpen({ kind: 'end' })} title="When does the game end?">
            <Flag size={16} aria-hidden="true" />
            <span>Full cities <b>{state.completedCitiesCount}/{TARGET_COMPLETED_CITIES}</b></span>
            <span data-glide-spot="marker-pile">New markers <b>{left}</b></span>
          </button>
          {isPhone
            ? <button type="button" className="ht-icon-btn" onClick={() => map.current?.show(!whole)} aria-label={whole ? 'Look closer' : 'Show the whole map'}>{whole ? <ZoomIn size={21} /> : <Maximize size={20} />}</button>
            : <button type="button" className="ht-btn" onClick={() => setOpen({ kind: 'log' })}><ScrollText size={17} aria-hidden="true" /> What happened</button>}
          {wide && sizes}
          <GameMenu
            theme="burgundy" seed={seed} guide={HANSA_GUIDE} playing={playing} onRules={() => setOpen({ kind: 'rules' })}
            lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
            actions={[
              ...(onSit && playing ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
              { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
              { id: 'rules', label: isPhone ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => setOpen({ kind: 'rules' }) },
              isPhone
                ? { id: 'log', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => setOpen({ kind: 'log' }) }
                : { id: 'hotkeys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setOpen({ kind: 'keys' }) },
            ]}
            onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
          />
        </header>
        <HansaPlayers state={state} youId={youId} actingId={acting?.id ?? null} counted={counted} onOpen={(playerId) => setOpen({ kind: 'desk', playerId })} />
        <div className="ht-now" data-ask={ask !== null || undefined}>{now}</div>
        <div className={`ht-stage ${setupAnim.waveClass('map')}`}>
          {(!isPhone || myTurn) && tipBox}
          <div className="ht-map-wrap">
            <HansaMap
              ref={map} whole={whole} onWhole={setWhole} state={state} targets={targets} picking={picking} picked={picked} ghost={ghost} network={network} networkColor={players.find((p) => p.id === networkOf)?.colorHex ?? ''}
              deciding={mine} focus={focus} hold={Boolean(scene) && !peeking} onHit={onHit}
            />
            {!isPhone && !wide && sizes}
          </div>
        </div>
        {me && wide && <aside className="ht-side">{desk(me, false)}</aside>}
        {playing && (me && (!isPhone || myTurn)
          ? <HansaDock state={state} me={me} open={myTurn} mode={mode} piece={piece} onPiece={(type) => { if (mode !== 'place') changeMode('place'); setPiece(type); }} onAction={onAction} onDesk={wide ? undefined : () => setOpen({ kind: 'desk', playerId: me.id })} numbered={!isPhone} />
          : isPhone && (
            // As high as the buttons, so that the map keeps its place.
            <section className="ht-dock is-waiting" aria-label="Before that">
              {tipBox ?? <ol>{news.slice(last === news || last === news[0] ? 1 : 0, 6).map((line, i) => <li key={news.length - i}>{line}</li>)}</ol>}
              {me && !tipBox && <button type="button" className="ht-desk-btn" onClick={() => setOpen({ kind: 'desk', playerId: me.id })}><ScrollText size={18} aria-hidden="true" /> {shared ? `${me.name}’s desk` : 'My desk'}</button>}
            </section>
          ))}
      </div>

      <SetupStageToast setup={setupAnim} />
      {playing && (
        <Moment
          id={near ? `end ${near.id}` : begun ? 'start' : 'setup'} theme="burgundy" hold={setupAnim.isAnimating || covered || isNews}
          title={near ? 'The end is near' : starts} text={near ? near.text : START_TEXT}
        />
      )}

      {choosing && (
        <ClaimDialog
          state={state} youId={youId} onLook={() => setLooking(true)} onChoose={(choice) => act({ type: 'resolve-claim-route', ...by, choice })}
          onNothing={(better) => (better ? setAsking({ kind: 'nothing' }) : act({ type: 'resolve-claim-route', ...by, choice: { kind: 'none' } }))}
        />
      )}
      {asking?.kind === 'nothing' && (
        <AskFirst title="Take nothing?" yes="Take nothing" no="Choose something" theme="burgundy" onNo={() => setAsking(null)} onYes={() => act({ type: 'resolve-claim-route', ...by, choice: { kind: 'none' } })}>
          You get no office and no better skill for this road. All its pieces go back to your stock.
        </AskFirst>
      )}
      {asking?.kind === 'claim' && me && (() => {
        const warning = claimWarning(state, me.id, asking.routeId, youId);
        return warning && (
          <AskFirst title={warning.title} yes={warning.yes} no="Not yet" theme="burgundy" onNo={() => setAsking(null)} onYes={() => act({ type: 'claim-route', ...by, routeId: asking.routeId })}>
            {warning.reasons.map(({ city, label, text }) => <p key={label ?? city}><b>{label ?? `Office in ${city}`}:</b> {text}</p>)}
            <p>{warning.text}</p>
          </AskFirst>
        );
      })()}
      {asking?.kind === 'end' && (
        <AskFirst title="End your turn now?" yes="End turn" no="Go on" theme="burgundy" onNo={() => setAsking(null)} onYes={() => act({ type: 'end-turn', ...by })}>
          You still have {state.actionsRemaining === 1 ? 'an action' : `${state.actionsRemaining} actions`}. {state.actionsRemaining === 1 ? 'It is' : 'They are'} lost then.
        </AskFirst>
      )}
      {asking?.kind === 'income' && me && <IncomeDialog me={me} onClose={() => setAsking(null)} onTake={(traders, merchants) => act({ type: 'income', ...by, traders, merchants })} />}
      {asking?.kind === 'push' && me && <PushDialog state={state} me={me} house={asking.house} onClose={() => setAsking(null)} onPay={(way) => push(asking.house, way)} />}
      {asking?.kind === 'skill' && me && <SkillDialog state={state} me={me} onClose={() => setAsking(null)} onPick={(upgradeTrack) => act({ type: 'use-bonus-marker', ...by, markerId: asking.marker.id, upgradeTrack })} />}
      {asking?.kind === 'swap' && me && marker && <SwapDialog state={state} me={me} cityId={asking.cityId} onClose={() => setAsking(null)} onSwap={(swapLeftIndex) => act({ type: 'use-bonus-marker', ...by, markerId: marker.id, cityId: asking.cityId, swapLeftIndex })} />}

      {deskOf && <Sheet title={deskOf.id === youId ? 'Your desk' : `${deskOf.name}’s desk`} onClose={() => setOpen(null)}>{desk(deskOf, true)}</Sheet>}
      {open?.kind === 'city' && <CityDialog state={state} cityId={open.cityId} youId={youId} onClose={() => setOpen(null)} />}
      {open?.kind === 'marker' && state.routeBonusMarkers[open.routeId] && <MarkerDialog marker={state.routeBonusMarkers[open.routeId]!} routeId={open.routeId} onClose={() => setOpen(null)} />}
      {open?.kind === 'end' && <EndDialog state={state} youId={youId} onClose={() => setOpen(null)} />}
      {open?.kind === 'log' && <LogDialog state={state} youId={youId} onClose={() => setOpen(null)} />}
      {open?.kind === 'rules' && <HansaRules onClose={() => setOpen(null)} />}
      {open?.kind === 'keys' && <HotkeysGuideModal title="Keys" shortcuts={HOTKEYS} onClose={() => setOpen(null)} />}

      {!playing && state.finalScores && (
        <div onClick={() => { if (!counted) setCounted(true); }}>
          <FinalCount
            match={seed} rows={finalRows(state)} winners={state.winnerIds} reason={tieText(state)} meId={youId} theme="burgundy"
            players={players.map((p) => ({ id: p.id, name: p.name, color: p.colorHex, image: pieceImage('merchant', p.colorId) }))}
            next={<NextGame lan={lan} seats={players} onLocal={onNewGame} theme="burgundy" />}
          />
          {rematchNote}
        </div>
      )}
      {scene && sceneWords && (() => {
        const { reward, pushed = 'trader' } = scene;
        const type = reward && 'pieceType' in reward ? reward.pieceType : 'trader';
        const side = (id: string, roleLabel: string, piece: PieceType) => {
          const p = getPlayerById(state, id);
          return {
            roleLabel, name: p.id === youId ? 'You' : p.name, accentColor: p.colorHex, imageFit: 'contain' as const, stats: [{ label: 'Points', value: String(p.vp) }],
            imageUrl: reward?.kind === 'upgrade' ? HANSA_ASSETS.trackIcon(reward.track) : pieceImage(piece, p.colorId),
          };
        };
        return (
          <CombatCutsceneModal
            kicker={sceneWords.kicker} title={sceneWords.title} accentColor={getPlayerById(state, scene.actorPlayerId).colorHex} autoCloseMs={sceneMs(scene)}
            peekBoard={peeking} onTogglePeek={() => setPeeking((v) => !v)} onClose={closeScene}
            onDisableCutscenes={() => { setCutscenesEnabled(false); closeScene(); }}
            leftSide={side(scene.actorPlayerId, scene.kind === 'displaced' ? 'Pushes' : 'Claims', type)}
            rightSide={scene.targetPlayerId ? side(scene.targetPlayerId, 'Is pushed out', pushed) : undefined}
            centerBadge={sceneWords.badge && { ...sceneWords.badge, tone: 'gold' }}
          >
            <ul className="ht-scene">{sceneWords.lines.map((line) => <li key={line}>{line}</li>)}</ul>
          </CombatCutsceneModal>
        );
      })()}
    </div>
  );
};
