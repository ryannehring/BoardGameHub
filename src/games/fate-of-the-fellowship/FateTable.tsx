import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Keyboard, ScrollText, Sparkles, UserPlus, X } from 'lucide-react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, TurnLine, useTableTurn } from '../../hub/tableCoach';
import { TableDialog } from '../../hub/TableDialog';
import { holdTaps } from '../../hub/taps';
import { NextGame } from '../../hub/tableRoom';
import type { useLanRoom } from '../../hub/useLanRoom';
import { useStory } from '../../hub/useStory';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { PHONE_LANDSCAPE_QUERY, PHONE_QUERY, useMediaQuery } from '../../hub/useViewport';
import { playComputerStep } from './ai';
import { FOTF_ASSETS } from './assets';
import { eventTargets, heroOnTurn, locksOf, lostActions } from './choices';
import { LOCATIONS, OBJECTIVES } from './data';
import { applyAction, findPayment, getActingSeat, getCharacterRemainingActions, getObjectiveReadiness, getTotalActionsLeftThisTurn } from './engine';
import {
  DiscardPanel, DrawPanel, eventNeedsPlace, firstStep, HeroRow, MirrorPanel, NewsPanel, questionOf, ShadowPanel, StepPanel, tagsOf, targetsOf, TurnPanel, WatchPanel, type Step,
} from './FateDock';
import { FateEnding } from './FateEnding';
import { FateHand } from './FateHand';
import { FateHelpCard, FateRules, type Look, type LookDeed } from './FateHelpCard';
import { FateMap, type FateMapHandle, type MapMark } from './FateMap';
import { DiceScene, isBigNews, NewsScene, rollName, throwsOf, type Roll } from './FateScenes';
import { FateChips, FatePages, PeopleList, QuestList, turnsLeft, type Page } from './FateStatus';
import { FATE_GUIDE } from './guide';
import { nowText } from './nowText';
import { withBoard } from './story';
import { actions, andList, forReader, heroInText, newsInText, placeInText, questWon, symbolsInText, verb } from './tell';
import type { CharacterId, FateAction, FateGameState, LocationId, ObjectiveId, PlayerCard, StoryEvent, SymbolType } from './types';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2'], label: 'Choose the hero who acts' },
  { keys: ['←', '→', 'Tab'], label: 'Go through the places or the cards you can choose' },
  { keys: ['Enter'], label: 'Press the big button' },
  { keys: ['Esc'], label: 'Close, or choose again' },
  { keys: ['P'], label: 'Look at the board while a pop-up is open' },
  { keys: ['Q'], label: 'The quests' },
  { keys: ['H'], label: 'All heroes and all cards' },
  { keys: ['I'], label: 'About the place where your hero stands' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['+', '-', '0'], label: 'Make the map larger or smaller, or show all of it' },
  { keys: ['?'], label: 'This list' },
];

/** Upright tablets get the map in full width as well. */
const NARROW_QUERY = `${PHONE_QUERY}, (max-width: 1100px) and (orientation: portrait)`;

/** For each step of a computer player: long enough for a piece to walk, and to read what it did. */
const COMPUTER_STEP_MS = 1600;
const COMPUTER_BIG_STEP_MS = 2500;
/** Frodo and Sam arrive first, then the dice search for them. */
const WALK_MS = 1700;
const BEFORE_DICE_MS = 600;
/** Nobody waits for ever for a pop-up that somebody else has left open. */
const SCENE_MOST_MS = 30000;
const DICE_MOST_MS = 16000;
/** Tips wait until the big “Your turn!” has left. */
const MOMENT_MS = 4200;
const CARD_MS = 1200;
const MARCH_MS = 1900;

const PAID: readonly FateAction['type'][] = ['TRAVEL', 'PREPARE', 'MUSTER', 'ATTACK', 'CAPTURE', 'SHARE_CARD', 'COMPLETE_OBJECTIVE'];
const LOCAL_DISMISS_TYPES: readonly FateAction['type'][] = ['SEARCH_CONFIRM', 'BATTLE_CONFIRM', 'DISCARD_HAND_CARD', 'REORDER_SHADOW_TOP', 'END_ACTIONS', 'DRAW_PLAYER_CARDS'];

/** Something chosen on this screen. It is over as soon as `moment` changes. */
function useChoice<T>(moment: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ moment, value: start });
  return [choice.moment === moment ? choice.value : start, (value) => setChoice({ moment, value })];
}

/** True a while after `key` came up. What was there when the page was opened has waited long enough. */
function useAfter(key: string | null, ms: number): boolean {
  const [due, setDue] = useState(key);
  useEffect(() => {
    if (key === due) return;
    const timer = window.setTimeout(() => setDue(key), key === null ? 0 : ms);
    return () => window.clearTimeout(timer);
  }, [key, due, ms]);
  return key !== null && key === due;
}

function promptRoll({ pendingPrompt }: FateGameState): Roll | null {
  return pendingPrompt?.kind === 'battle-mitigate' ? { kind: 'battle', report: pendingPrompt.battle }
    : pendingPrompt?.kind === 'search-mitigate' ? { kind: 'search', report: pendingPrompt.search } : null;
}
const eventRoll = (event: StoryEvent | null): Roll | null =>
  event?.kind === 'battle' ? { kind: 'battle', report: event.battle } : event?.kind === 'search' ? { kind: 'search', report: event.search } : null;

/** Where the news happen: the map goes there, and marks it. */
function markOf(event: StoryEvent): MapMark {
  switch (event.kind) {
    case 'card': return { from: event.from, to: event.to, tone: 'bad' };
    case 'darken':
    case 'fallen': return { to: event.place, tone: 'bad' };
    case 'freed': return { to: event.place, tone: 'good' };
    case 'quest': return { to: OBJECTIVES[event.quest].location, tone: 'good' };
    case 'battle': return { to: event.battle.locationId, tone: 'news' };
    case 'search': return { to: event.search.locationId, tone: 'news' };
  }
}

type Ask = { kind: 'lose'; action: FateAction; by: CharacterId; hero: CharacterId; left: number } | { kind: 'end' } | { kind: 'quest'; hero: CharacterId; id: ObjectiveId };

interface FateTableProps {
  state: FateGameState;
  lan: ReturnType<typeof useLanRoom<FateGameState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const FateTable: React.FC<FateTableProps> = ({ state, lan, onNewGame, onBackHome, onSit }) => {
  const narrow = useMediaQuery(NARROW_QUERY);
  const sideways = useMediaQuery(PHONE_LANDSCAPE_QUERY);
  const roomy = useMediaQuery('(min-width: 1240px)');
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('fate-of-the-fellowship');
  const tips = useFirstTimeTips('fate-of-the-fellowship');
  const { seed } = state;

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = state.players.filter((p) => !p.isAi || p.standIn);
  const shared = !online && people.length > 1;
  const me = online ? (lan.controlledPlayerId === null ? null : Number(lan.controlledPlayerId)) : shared ? null : people[0]?.index ?? 0;
  /** Somebody at this device moves this seat. */
  const isHere = (now: FateGameState, seat: number) => !now.players[seat].isAi && (!online || seat === me);

  // ---- What has happened, told step by step on every device ----
  const opened = promptRoll(state);
  const [closedRoll, setClosedRoll] = useMatchMemory('fate.roll', seed, opened ? rollName(opened) : '');
  const [landed, setLanded] = useMatchMemory('fate.landed', seed, { id: opened?.report.id ?? '', throws: opened ? throwsOf(opened) : [] });
  const [closedNews, setClosedNews] = useState(0);
  /** Whoever is on turn closes bad news with a tap, and has all the time to read it. */
  const reads = useRef(false);
  const story = useStory<FateGameState, StoryEvent>(state, {
    steps: (event, now) => {
      const told = Math.max(1400, readingMs(newsInText(event)) - 900);
      const roll = eventRoll(event);
      if (roll) return [...(isHere(now, roll.report.actorPlayerIndex) ? [] : [{ name: 'watch', ms: 0 }]), { name: 'go', ms: 900, shows: true }];
      // The last move is told by the ending.
      const last = now.status !== 'playing' && event.id === now.story?.at(-1)?.id;
      if (cutscenesEnabled && isBigNews(event) && !last) return [{ name: 'scene', ms: 0 }, { name: 'go', ms: MARCH_MS, shows: true }, { name: 'told', ms: 900 }];
      return [{ name: 'card', ms: CARD_MS }, { name: 'go', ms: MARCH_MS, shows: true }, { name: 'told', ms: told }];
    },
    apply: (base, event) => withBoard(eventRoll(event) ? { ...base, pendingPrompt: null } : base, event.after),
    waits: (event, step, _now, ms) => (step === 'scene' ? closedNews !== event.id && (reads.current || ms < SCENE_MOST_MS)
      : step === 'watch' && cutscenesEnabled && ms < DICE_MOST_MS && closedRoll !== rollName(eventRoll(event)!)),
  })!;
  const { shown, busy, event: news } = story;

  const playing = shown.status === 'playing';
  const over = state.status !== 'playing' && !busy;
  const acting = getActingSeat(shown);
  const active = shown.players[shown.activePlayerIndex];
  const called = playing && isHere(shown, acting);
  const mine = called && !busy;
  const prompt = shown.pendingPrompt;
  /** The normal part of the turn: nothing is asked, and the heroes can act. */
  const free = mine && shown.phase === 'actions' && !prompt;
  useTableTurn({ mine: called, online, name: 'Fate of the Fellowship' });

  const youId = shared ? null : me;
  const nameOf = (seat: number) => (seat === youId ? 'you' : state.players[seat].name);
  const names = state.players.map((p) => p.name);
  const ownSeat = online ? me : shared ? acting : me;
  const own = ownSeat === null ? null : shown.players[ownSeat];

  // ---- What is chosen on this screen ----
  const turn = `${shown.round}/${shown.activePlayerIndex}`;
  const [pickedHero, setPickedHero] = useChoice<CharacterId | null>(`${turn}/${shown.primaryActionsLeft}/${shown.secondaryActionsLeft}`, null);
  const hero = pickedHero ?? heroOnTurn(shown);
  const moment = `${turn}/${shown.phase}/${prompt?.kind}/${shown.nextUid}`;
  const [step, setStep] = useChoice<Step | null>(moment, null);
  const [putAway, setPutAway] = useChoice<string | null>(moment, null);
  const mirror = prompt?.kind === 'mirror-reorder' ? prompt.cardUids : null;
  const [order, setOrder] = useChoice<string[] | null>(moment, null);
  const [ask, setAsk] = useChoice<Ask | null>(moment, null);
  const [look, setLook] = useState<Look | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);

  // ---- Moves ----
  const { mutateShared } = lan;
  const localDismissRef = useRef(0);
  const send = (action: FateAction) => {
    if (LOCAL_DISMISS_TYPES.includes(action.type)) localDismissRef.current = performance.now();
    return mutateShared(
      (now) => (now.status === 'playing' && isHere(now, getActingSeat(now)) ? applyAction(now, action) : now),
      // Somebody may have come or gone in the meantime. If the match itself went on, this move is out of date.
      (then, now) => now.round === then.round && now.activePlayerIndex === then.activePlayerIndex && now.phase === then.phase && now.rngCalls === then.rngCalls
        && now.primaryActionsLeft === then.primaryActionsLeft && now.secondaryActionsLeft === then.secondaryActionsLeft,
    );
  };
  const act = (action: FateAction) => {
    const by = PAID.includes(action.type) && 'characterId' in action ? action.characterId : undefined;
    const lost = by && lostActions(shown, by);
    if (by && lost) setAsk({ kind: 'lose', action, by, ...lost });
    else send(action);
  };
  const end = () => (getTotalActionsLeftThisTurn(shown) > 0 ? setAsk({ kind: 'end' }) : send({ type: 'END_ACTIONS' }));
  const ready = free ? shown.objectives.flatMap(({ id }) => {
    const by = [hero, ...active.characterIds].find((h) => getObjectiveReadiness(shown, h, id).canComplete);
    return by ? [{ id, hero: by }] : [];
  }) : [];

  // ---- Dice and big news over the table ----
  const watched = busy ? (story.step === 'watch' ? eventRoll(news) : null) : promptRoll(shown);
  const walked = useAfter(watched?.report.id ?? null, watched?.kind === 'search' ? WALK_MS : BEFORE_DICE_MS);
  const rollMine = watched !== null && !busy && isHere(shown, watched.report.actorPlayerIndex);
  const dice = watched && walked && (rollMine || (cutscenesEnabled && closedRoll !== rollName(watched))) ? watched : null;
  const bigNews = busy && story.step === 'scene' && isBigNews(news) ? news : null;
  reads.current = (bigNews?.kind === 'darken' || bigNews?.kind === 'fallen') && isHere(shown, shown.activePlayerIndex);
  const [peeking, setPeeking] = useChoice(`${dice?.report.id ?? ''}/${bigNews?.id ?? ''}`, false);
  const scene = Boolean(dice || bigNews);
  const covered = (scene && !peeking) || Boolean(look || page || ask) || rulesOpen || logOpen || hotkeysOpen;
  const scenesOff = () => setCutscenesEnabled(false);

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const lies = promptRoll(state);
  const unread = lies !== null && cutscenesEnabled && closedRoll !== rollName(lies);
  const readLongEnough = useAfter(unread ? rollName(lies) : null, DICE_MOST_MS);
  const computerMoves = state.status === 'playing' && state.players[getActingSeat(state)].isAi && lan.runsComputers && !busy && (!unread || readLongEnough) && (online || !covered);
  const pause = lies ? (cutscenesEnabled ? 800 : COMPUTER_BIG_STEP_MS) : state.phase !== 'actions' || state.log[0]?.tone === 'combat' ? COMPUTER_BIG_STEP_MS : COMPUTER_STEP_MS;
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (now.status === 'playing' && now.players[getActingSeat(now)].isAi ? playComputerStep(now) : now), undefined, true);
    }, pause);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, pause, mutateShared]);

  // ---- The map ----
  const map = useRef<FateMapHandle>(null);
  const targets = free ? targetsOf(shown, hero, step) : [];
  const tags = targets.length ? tagsOf(shown, hero, step) : {};
  const target = step && 'to' in step ? step.to : null;
  const lately = shown.log[0]?.at;
  const mark = busy && news ? (story.step === 'watch' ? null : markOf(news)) : playing && !called && lately ? { to: lately, tone: 'news' as const } : null;
  const heroAt = shown.characters[hero].location;
  const focus = watched ? [watched.report.locationId]
    : mark ? (mark.from ? [mark.from, mark.to] : [mark.to])
    : targets.length ? (step?.kind === 'aim' && step.card ? targets : [heroAt, ...targets])
    : free || (playing && !called) ? [heroAt] : null;
  const locks = free ? locksOf(shown, hero) : null;
  const canTravelTo = (id: LocationId) => Boolean(locks && !locks.travel && LOCATIONS[heroAt].connections.includes(id));
  const travelTo = (to: LocationId) => setStep({ ...firstStep(shown, hero, 'travel'), to } as Step);
  const onPlace = (id: LocationId) => {
    if (step && 'to' in step && targets.includes(id) && step.to !== id) setStep({ ...step, to: id });
    else if (!step && canTravelTo(id)) travelTo(id);
    else setLook({ kind: 'place', id });
  };

  // ---- Cards ----
  const discarding = mine && prompt?.kind === 'discard-to-limit';
  const picks = discarding || (free && step?.kind === 'give') ? () => true : free && step?.kind === 'collect' ? (card: PlayerCard) => card.kind === 'region' : null;
  const picked = discarding ? putAway : step && 'card' in step && typeof step.card === 'string' ? step.card : null;
  const onCard = (card: PlayerCard) => {
    if (discarding) setPutAway(card.uid);
    else if (free && (step?.kind === 'collect' || step?.kind === 'give')) setStep({ ...step, card: step.card === card.uid ? null : card.uid });
    else setLook({ kind: 'card', card });
  };
  const onHero = (id: CharacterId) => {
    if (free && active.characterIds.includes(id) && id !== hero) {
      setPickedHero(id);
      if (step && !(step.kind === 'aim' && step.card)) setStep(null);
    } else setLook({ kind: 'hero', id });
    map.current?.goTo(shown.characters[id].location);
  };

  /** What the open pop-up can start. */
  const deeds = ((): LookDeed[] => {
    if (!look || !free || !locks) return [];
    const go = (next: () => void) => () => { setLook(null); setPage(null); next(); };
    if (look.kind === 'place' && canTravelTo(look.id)) return [{ label: `Travel here with ${heroInText(hero)}`, onGo: go(() => travelTo(look.id)) }];
    if (look.kind === 'quest') {
      const can = ready.find((r) => r.id === look.id);
      return can ? [{ label: 'Finish it now', onGo: go(() => setAsk({ kind: 'quest', ...can })) }] : [];
    }
    if (look.kind !== 'card' || !active.hand.some((c) => c.uid === look.card.uid)) return [];
    const { card } = look;
    if (!card.eventId) return [{ label: `Trade it at ${placeInText(heroAt)} (1 action)`, lock: locks.collect && `${heroInText(hero)}: ${locks.collect.toLowerCase()}`, onGo: go(() => setStep({ kind: 'collect', card: card.uid })) }];
    if (!eventNeedsPlace(card.eventId)) return [{ label: 'Play it (free)', onGo: go(() => send({ type: 'PLAY_EVENT', playerIndex: active.index, cardUid: card.uid })) }];
    return [{ label: 'Choose a place', lock: eventTargets(shown, card.eventId)?.length ? null : 'There is no place for it now', onGo: go(() => setStep({ kind: 'aim', to: null, card })) }];
  })();

  // ---- What the others did ----
  const read = (text: string) => forReader(text, names, youId);
  const others = useMemo(() => {
    const { log } = shown;
    const atIt = log[0]?.seat === me && log[0]?.round === shown.round;
    // Whoever plays reads what came of the last step, and before the first one all that happened since the last turn.
    if (me === null || shown.players.length === 1 || atIt) return log.length > 1 ? [read(log[0].text)] : [];
    const since = log.findIndex((e) => e.seat === me);
    return log.slice(0, since < 0 ? Math.max(0, log.length - 1) : since).slice(0, 30).map((e) => read(e.text));
  }, [shown.log, me, names.join()]);
  const turnLog = shown.log.filter((e) => e.seat === shown.activePlayerIndex && e.round === shown.round).slice(0, 8).map((e) => ({ id: e.id, text: read(e.text) }));

  // ---- The end ----
  const [told, setTold] = useState(false);

  // ---- The big moments ----
  const fresh = state.round === 1 && state.activePlayerIndex === 0 && state.primaryCharacterId === null && state.phase === 'actions';
  const [begun, setBegun] = useMatchMemory('fate.begun', seed, !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  const turns = turnsLeft(shown);
  const lastTurn = shown.playerDeck.length < 2;
  const lastMoment = useRef('setup');
  if (begun && playing && shown.phase === 'actions' && (called || lastTurn)) lastMoment.current = turn;
  const starts = shown.round === 1 && shown.activePlayerIndex === 0;
  const alone = state.players.length === 1;
  const quests = state.objectives.length - 1;

  // ---- First-time tips, one at a time, over the edge of the map ----
  const settled = useAfter(begun ? turn : null, MOMENT_MS);
  const tip = !mine || covered || !settled ? null : ([
    ...(step?.kind === 'fight' ? [{ id: 'fight', title: 'A battle', text: 'You need as many hits as there are enemies. You can attack again with the next action.' }] : []),
    ...(free && !step && !ready.length ? [
      { id: 'heroes', title: 'Your heroes', text: 'Tap a face to choose who acts, and again to read what this hero can do.' },
      { id: 'map', title: 'White towers and stars', text: 'A white tower is a Haven: collect symbols there. A star is a quest: pay for it there with symbols. Tap any place to read about it.' },
    ] : []),
    ...(shown.phase === 'shadow' && !prompt ? [{ id: 'shadow', title: 'Keep troops in your Havens', text: 'If enemies reach a Haven and none of our troops are left there, it falls: 2 Hope lost.' }] : []),
  ].find((t) => tips.isNew(t.id)) ?? null);

  // ---- Keyboard ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups, scenes and dialogs have their own keys.
      if (scene || hotkeysOpen || document.querySelector('dialog[open], .hm-menu[open], .fotf-end')) return;
      const key = e.key.toLowerCase();
      if (key === '?') setHotkeysOpen(true);
      else if (key === 'g') setRulesOpen(true);
      else if (key === 'l') setLogOpen(true);
      else if (key === 'q') setPage('quests');
      else if (key === 'h') setPage('people');
      else if (key === 'i') setLook({ kind: 'place', id: target ?? heroAt });
      else if (key === '+' || key === '=') map.current?.zoomBy(1.3);
      else if (key === '-') map.current?.zoomBy(1 / 1.3);
      else if (key === '0') map.current?.showAll();
      else if (key === 'escape' && step) setStep(null);
      else if (free && active.characterIds[Number(key) - 1]) setPickedHero(active.characterIds[Number(key) - 1]);
      else if (mine && (key.startsWith('arrow') || (key === 'tab' && (targets.length > 0 || picks)))) {
        const by = key === 'arrowleft' || key === 'arrowup' || e.shiftKey ? -1 : 1;
        const next = <T,>(all: readonly T[], now: T | null) => all[(all.indexOf(now as T) + by + all.length + (now === null && by < 0 ? 1 : 0)) % all.length];
        if (step && 'to' in step && targets.length) setStep({ ...step, to: next(targets, step.to) });
        else if (picks && own?.hand.some(picks)) onCard(next(own.hand.filter(picks), own.hand.find((c) => c.uid === picked) ?? null));
        else return;
      } else if (key === 'enter') {
        if (e.target instanceof Element && e.target.closest('button, a, summary, [role="button"]')) return;
        document.querySelector<HTMLButtonElement>('.fotf-dock [data-main]:not(:disabled)')?.click();
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // ---- The parts of the table ----
  const menu = (
    <GameMenu
      theme="burgundy" seed={seed} guide={FATE_GUIDE} playing={state.status === 'playing'} onRules={() => setRulesOpen(true)}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        ...(onSit && state.status === 'playing' ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rules', label: narrow ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => setRulesOpen(true) },
        { id: 'log', label: narrow ? 'What happened so far' : 'What happened so far (L)', icon: <ScrollText size={15} />, onClick: () => setLogOpen(true) },
        ...(narrow ? [] : [{ id: 'hotkeys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setHotkeysOpen(true) }]),
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );

  const canGoOn = busy && news?.kind === 'card' && called && state.phase === 'shadow' && state.activePlayerIndex === shown.activePlayerIndex && state.status === 'playing';
  const telling = busy && news !== null && story.step !== 'watch';
  // Guard against taps landing on buttons that appear by themselves (skip for local user-initiated dismissals and our own roll wrap-up).
  const panel = telling ? (canGoOn ? 'shadow' : 'news') : !mine ? 'watch' : prompt?.kind ?? shown.phase;
  const ownRollNow = telling && (news?.kind === 'battle' || news?.kind === 'search') && isHere(shown, news.kind === 'battle' ? news.battle.actorPlayerIndex : news.search.actorPlayerIndex);
  const prevPanelRef = useRef({ panel, turn, ownRoll: ownRollNow });
  useLayoutEffect(() => {
    const prev = prevPanelRef.current;
    prevPanelRef.current = { panel, turn, ownRoll: ownRollNow };
    if (prev.panel === panel && prev.turn === turn) return;
    if (ownRollNow || (prev.ownRoll && panel === 'actions')) {
      localDismissRef.current = 0;
      return;
    }
    if (performance.now() - localDismissRef.current < 1000) {
      localDismissRef.current = 0;
      return;
    }
    holdTaps();
  }, [panel, turn]);
  const dock = telling ? (
    <NewsPanel
      news={news} told={story.step !== 'card' && story.step !== 'scene'}
      next={canGoOn ? {
        label: state.shadowCardsRemainingToDraw === 1 ? 'Turn over the last Shadow card' : `Turn over a Shadow card (${state.shadowCardsRemainingToDraw} left)`,
        off: story.step !== 'told' || state.story?.at(-1)?.id !== news.id,
        onGo: () => { localDismissRef.current = performance.now(); story.skip(); send({ type: 'DRAW_NEXT_SHADOW_CARD' }); },
      } : null}
    />
  )
    : !mine ? (
      <WatchPanel title={over ? 'The last turn' : `${active.index === youId ? 'Your' : `${active.name}’s`} turn so far`} lines={turnLog}>
        {!over && own && !called && <HeroRow state={shown} seat={own} hero={null} onHero={onHero} />}
      </WatchPanel>
    )
    : discarding ? <DiscardPanel seat={shown.players[acting]} picked={putAway} onAct={act} />
    : mirror ? <MirrorPanel state={shown} order={order ?? mirror} onOrder={setOrder} onAct={act} />
    : watched ? (
      <WatchPanel title="The dice are on the table" lines={turnLog.slice(0, 2)}>
        {peeking && <footer className="fotf-foot"><button type="button" className="fotf-btn is-go" onClick={() => setPeeking(false)}>Back to the dice</button></footer>}
      </WatchPanel>
    )
    : shown.phase === 'draw' ? <DrawPanel state={shown} onAct={act} />
    : shown.phase === 'shadow' ? <ShadowPanel state={shown} onAct={act} />
    : step ? <StepPanel state={shown} seat={active} hero={hero} step={step} onHero={setPickedHero} onStep={setStep} onAct={act} />
    : <TurnPanel state={shown} seat={active} hero={hero} onHero={onHero} onStep={setStep} onAct={act} onEnd={end} />;

  const askQuest = ask?.kind === 'quest' ? OBJECTIVES[ask.id] : null;
  const payment = askQuest ? { cards: findPayment(active, askQuest.requiredSymbols)?.map((i) => active.hand[i].title) ?? [], tokens: Object.fromEntries((Object.entries(askQuest.requiredSymbols) as [SymbolType, number][]).map(([s, n]) => [s, Math.min(n, active.tokens[s])])) } : null;
  const first = shown.primaryCharacterId;
  const seconds = active.characterIds.filter((h) => h !== first && getCharacterRemainingActions(shown, h) > 0);
  const leftFor: [n: number, who: string][] = !first ? [[shown.primaryActionsLeft, 'one hero'], [shown.secondaryActionsLeft, 'another']] : [
    ...(getCharacterRemainingActions(shown, first) > 0 ? [[getCharacterRemainingActions(shown, first), heroInText(first)] as [number, string]] : []),
    ...(seconds.length ? [[shown.secondaryActionsLeft, seconds.length > 1 ? 'another hero' : heroInText(seconds[0])] as [number, string]] : []),
  ];

  return (
    <div className="fotf-table" data-layout={sideways ? 'side' : narrow ? 'tall' : 'wide'} style={{ backgroundImage: `linear-gradient(180deg, rgba(14,10,7,0.72), rgba(10,7,5,0.88)), url(${FOTF_ASSETS.playmat})` }}>
      <AwayNote
        lan={lan} seats={state.players.map((p) => ({ id: String(p.index), name: p.name, standIn: p.standIn }))} waitingFor={state.status === 'playing' && getActingSeat(state) !== me ? String(getActingSeat(state)) : null}
        onStandIn={(id, on) => mutateShared((now) => applyAction(now, { type: 'STAND_IN', seat: Number(id), on }), () => true, true)}
      />
      <header className="fotf-top">
        {!narrow && <strong>Fate of the Fellowship</strong>}
        <FateChips state={shown} wide={roomy} onPage={setPage} />
        {menu}
      </header>

      <main>
        <FateMap state={shown} board={String(seed)} hero={free ? hero : null} targets={targets} target={target} tags={tags} mark={mark} focus={focus} hold={scene && !peeking} handle={map} onPlace={onPlace}>
          {tip && <div className="fotf-tip tc-theme" data-theme="burgundy"><CoachTip key={tip.id} tips={tips} id={tip.id} title={tip.title}>{tip.text}</CoachTip></div>}
          {ready.length > 0 && !step && (
            <div className="fotf-ready">{ready.map((r) => <button key={r.id} type="button" onClick={() => setAsk({ kind: 'quest', ...r })}><i aria-hidden="true">★</i> {OBJECTIVES[r.id].isFinal ? 'Destroy the Ring now' : `Finish the quest: ${OBJECTIVES[r.id].title}`}</button>)}</div>
          )}
        </FateMap>
      </main>

      <div className="fotf-side">
        <TurnLine theme="burgundy" className="fotf-line" mine={called && !busy} last={lan.error ?? (busy || step || over ? null : others)}>
          {free && step ? questionOf(shown, hero, step) : over && !told ? 'The last move …' : nowText(shown, { me, mine: called, shared, rolled: watched !== null && closedRoll === rollName(watched), news: busy ? news : null })}
        </TurnLine>
        {dock}
        {!narrow && (
          <div className="fotf-more">
            <h2>Quests</h2>
            <QuestList state={shown} seat={state.status === 'playing' ? own : null} onQuest={(id) => setLook({ kind: 'quest', id })} />
            <h2>The Fellowship</h2>
            <PeopleList state={shown} me={youId} onHero={(id) => setLook({ kind: 'hero', id })} />
            <button type="button" className="fotf-btn" onClick={() => setPage('people')}>See everybody’s cards</button>
          </div>
        )}
      </div>

      {own && state.status === 'playing' && (
        <FateHand
          key={own.index} seat={own} label={shared ? `${own.name}’s cards` : 'Your cards'} picks={picks} picked={picked}
          onCard={onCard} onSymbols={() => setPage('hope')}
        />
      )}

      <Moment
        id={lastMoment.current} theme="burgundy" hold={covered || busy || watched !== null}
        title={lastTurn ? 'The last turn!' : starts ? 'The quest begins!' : alone ? `Round ${shown.round}` : active.index === youId ? 'Your turn!' : `${active.name}’s turn!`}
        text={lastTurn ? 'Win with these actions. After them the cards run out.'
          : starts ? `${quests} quests, then Mount Doom. ${alone ? '' : active.index === youId ? 'You start.' : `${active.name} starts.`}`
          : turns <= state.players.length ? `Cards for only ${turns} more ${turns === 1 ? 'turn' : 'turns'}. Then the game is lost.` : alone ? '' : `Round ${shown.round}`}
      />

      {page && (
        <FatePages page={page} state={shown} me={youId} seat={state.status === 'playing' ? own : null} onPage={setPage} onClose={() => setPage(null)} onHero={(id) => setLook({ kind: 'hero', id })} onQuest={(id) => setLook({ kind: 'quest', id })} />
      )}
      {look && <FateHelpCard look={look} state={shown} me={youId} deeds={deeds} onLook={setLook} onClose={() => setLook(null)} />}
      {rulesOpen && <FateRules onClose={() => setRulesOpen(false)} />}
      {logOpen && (
        <div className="tc-theme" data-theme="burgundy">
          <TableDialog label="What happened" onDismiss={() => setLogOpen(false)} maxWidth={620} className="bgh-dialog tc-dialog fotf-sheet">
            <header><h2>What happened</h2><button type="button" className="tc-close" onClick={() => setLogOpen(false)} aria-label="Close: What happened"><X size={22} /></button></header>
            <ol className="fotf-page fotf-log">
              {shown.log.map((e, i, all) => (
                <li key={e.id} data-tone={e.tone}>{(i === 0 || all[i - 1].round !== e.round) && <h3>Round {e.round}</h3>}{read(e.text)}{e.hope !== undefined && <b> Hope: {e.hope}</b>}</li>
              ))}
            </ol>
          </TableDialog>
        </div>
      )}
      {hotkeysOpen && <HotkeysGuideModal title="Keys" shortcuts={HOTKEYS} onClose={() => setHotkeysOpen(false)} />}

      {ask?.kind === 'lose' && (
        <AskFirst title={`${verb(ask.hero, 'Is', 'Are')} ${heroInText(ask.hero)} done?`} yes={`${heroInText(ask.by)} now`} theme="burgundy" onNo={() => setAsk(null)} onYes={() => { setAsk(null); send(ask.action); }}>
          {heroInText(ask.hero)} still {verb(ask.hero, 'has', 'have')} {actions(ask.left)}. {ask.left === 1 ? 'It is' : 'Those are'} lost as soon as {heroInText(ask.by)} {verb(ask.by, 'does', 'do')} something.
        </AskFirst>
      )}
      {ask?.kind === 'end' && (
        <AskFirst title="End your turn now?" yes="End my turn" no="Go back" theme="burgundy" onNo={() => setAsk(null)} onYes={() => { setAsk(null); send({ type: 'END_ACTIONS' }); }}>
          You still have {leftFor.length === 1 ? `${actions(leftFor[0][0])} for ${leftFor[0][1]}` : `${actions(getTotalActionsLeftThisTurn(shown))}: ${andList(leftFor.map(([n, who]) => `${n} for ${who}`))}`}. When the turn is over, you draw 2 cards, and the Shadow moves.
        </AskFirst>
      )}
      {ask?.kind === 'quest' && askQuest && payment && (
        <AskFirst title={askQuest.isFinal ? 'Throw the Ring into the fire?' : `Finish ${askQuest.title}?`} yes={askQuest.isFinal ? 'Destroy the Ring' : 'Finish it'} theme="burgundy" onNo={() => setAsk(null)}
          onYes={() => { setAsk(null); act({ type: 'COMPLETE_OBJECTIVE', characterId: ask.hero, objectiveId: ask.id }); }}>
          You pay {andList([...(symbolsInText(payment.tokens) ? [symbolsInText(payment.tokens)] : []), ...(payment.cards.length ? [`${payment.cards.length === 1 ? 'the card' : 'the cards'} ${andList(payment.cards)}`] : [])])}, and 1 action of {heroInText(ask.hero)}.{askQuest.isFinal ? ' Then you have won.' : ` You win ${questWon(askQuest)}.`}
        </AskFirst>
      )}

      {dice && (
        <DiceScene
          key={dice.report.id} state={shown} roll={dice} mine={rollMine} live={!busy} actor={shown.players[dice.report.actorPlayerIndex].name} landed={landed.id === dice.report.id ? landed.throws : []}
          onLanded={(throws) => setLanded({ id: dice.report.id, throws })} peeking={peeking} onPeek={() => setPeeking(!peeking)} onAct={send}
          onClose={() => { localDismissRef.current = performance.now(); setPeeking(false); setClosedRoll(rollName(dice)); }} onOff={scenesOff}
        />
      )}
      {bigNews && (
        <NewsScene
          news={bigNews} nameOf={nameOf} stay={reads.current} peeking={peeking} onPeek={() => setPeeking(!peeking)}
          onClose={() => { localDismissRef.current = performance.now(); setPeeking(false); setClosedNews(bigNews.id); }} onOff={scenesOff}
        />
      )}
      {state.status !== 'playing' && (
        <FateEnding
          state={state} nameOf={nameOf} hold={busy} onTold={() => setTold(true)}
          next={<NextGame lan={lan} seats={state.players.map((p) => ({ id: String(p.index), name: p.name }))} onLocal={onNewGame} theme="burgundy" />}
        />
      )}
    </div>
  );
};
