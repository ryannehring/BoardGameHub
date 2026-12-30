import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { buildJackboxJoinUrl } from '../../../hub/lanNetwork';
import { CoachTip, useFirstTimeTips } from '../../../hub/partyCoach';
import { AskFirst, AwayNote, ConnectionNote, useTableTurn } from '../../../hub/tableCoach';
import { NextGame } from '../../../hub/tableRoom';
import { useAwaySeats } from '../../../hub/useAwaySeats';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography, type SetupWave } from '../../../hub/useSetupChoreography';
import { useCutscenesPreference } from '../../../hub/useTabletopPreferences';
import { useIsPhone, useIsTouch } from '../../../hub/useViewport';
import { countMovable, pushCounts } from '../engine/coreOps';
import {
  advanceFromPowersPhase,
  assignDamageToUnit,
  autoOptimizeRemainingDamage,
  beginAnyElement,
  beginReclaimOne,
  beginRitual,
  beginUsePower,
  cancelAnyElement,
  cancelPendingTargeting,
  chooseBlightCascadeLand,
  chooseDestroyPresenceLand,
  chooseEffectLand,
  chooseFearLand,
  chooseGrowthOption,
  chooseLandRushLand,
  choosePowerDeck,
  chooseRepeatPowerCard,
  confirmChooseElements,
  confirmPowerTarget,
  draftPowerCard,
  finishGatherTokens,
  finishPushTokens,
  forgetPowerCard,
  gatherOneToken,
  placePresenceOnLand,
  pushOneToken,
  restoreBoardMap,
  saveGameToStorage,
  selectChooseOption,
  selectPresenceTrack,
  selectReclaimOneCard,
  setActivePlayerIndex,
  setSelectedLand,
  skipRepeatPower,
  stepInvaderPhase,
  toggleChooseElement,
  togglePlayCard,
  togglePlayerReady,
  toggleShadowsReach,
} from '../engine/gameEngine';
import { spiritInnates } from '../engine/spirits';
import type { GameState, MovableTokenType, PendingInteraction } from '../engine/types';
import { cardZone, type HandCardAction } from '../powerPresentation';
import { shortLandName } from '../tableRules';
import {
  blightCosts, canPlayMore, choiceLine, finishWarning, firstTimeTip, guideLine, hasToAct, heldUpBy, isPowersPhase, isWasted, ownerOf, type Line,
} from '../tableTalk';
import { MapChoice, PendingActionModal } from './ActionModal';
import { CardReader, type CardInspection } from './CardReader';
import { LandDrawer, LogDrawer } from './Drawers';
import { EndGameOverlay, RulesHelpModal } from './EndGameOverlay';
import { IslandMap } from './IslandMap';
import { IslandSheet } from './IslandSheet';
import { useMoments } from './Moments';
import { SceneWindow } from './SceneWindow';
import { SpiritCornerHub, cornerPositionsFor } from './SpiritCornerHub';
import { SpiritPhoneTable } from './SpiritPhone';
import { SpiritSheetOverlay, SteamHandDrawer } from './SpiritSheetOverlay';
import { SpiritTvTable, toggleFullScreen } from './SpiritTvTable';
import {
  STEP_GUARD_MS,
  SteamFlowBar,
  SteamGameMenu,
  SteamLeftRibbon,
  SteamRightFlowDock,
  stepKey,
} from './SteamFlowBar';
import { DialogPeekContext, TableDialog } from './TableDialog';
import { TV_LEAD_MS, useNews, useScenes } from './useScenes';

const HOTKEYS: [string[], string][] = [
  [['H'], 'Show or hide your cards'],
  [['B'], 'Show or hide the spirit board'],
  [['Space', 'Enter'], 'The big button: finish your cards, finish the powers, or the next step of the Invaders'],
  [['U', 'J'], 'Use your first or second innate power, once its elements are there'],
  [['A'], 'Let the Invaders’ steps run by themselves (without a room)'],
  [['1', '–', '4'], 'Look at spirit 1 to 4'],
  [['[', ']'], 'Previous or next spirit'],
  [['L'], 'About a land'],
  [['C'], 'What has happened so far'],
  [['P'], 'Peek at the board during a choice or a cutscene'],
  [['V'], 'Cutscenes on or off'],
  [['K'], 'What the marks on the map mean'],
  [['G'], 'All the rules'],
  [['M'], 'Menu'],
  [['S'], 'Save this game (without a room)'],
  [['?'], 'This list'],
  [['Esc'], 'Close boards, cards and pop-ups'],
];

const TV_HOTKEYS: typeof HOTKEYS = [
  [['Q'], 'Show or hide the join code'],
  [['F'], 'Full screen'],
  [['V'], 'Cutscenes on or off'],
  [['P'], 'Peek at the board during a cutscene'],
  [['G'], 'All the rules'],
  [['?'], 'This list'],
  [['Esc'], 'Close pop-ups'],
];

const SI_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Charting Ocean & Island Boards…', delayMs: 0 },
  { id: 'dahan', label: 'Placing Dahan & Starting Blight…', delayMs: 360 },
  { id: 'invaders', label: 'Placing Invaders & Island Tokens…', delayMs: 920 },
  { id: 'presence', label: 'Placing Spirit Presence & Awakening Spirits…', delayMs: 1480 },
  { id: 'flow', label: 'Setting Invader Track, Fear & Blight…', delayMs: 2020 },
  { id: 'hand', label: 'Preparing Turn Guidance & Power Hand…', delayMs: 2440 },
];

/** Time to read a step of the Invaders before the next one comes by itself. */
const AUTO_STEP_MS = 3400;
/** How long the last move stays in sight before the result covers it. */
const LAST_LOOK_MS = 2800;

/** What a tap on a land means, for each choice of a land. */
const CHOOSE_LAND: Partial<Record<PendingInteraction['type'], (state: GameState, landId: string) => GameState>> = {
  place_presence: placePresenceOnLand,
  target_power: confirmPowerTarget,
  blight_cascade: chooseBlightCascadeLand,
  destroy_presence: chooseDestroyPresenceLand,
  choose_fear_land: chooseFearLand,
  choose_effect_land: chooseEffectLand,
  prussia_land_rush: chooseLandRushLand,
};

interface Question { about: string; title: string; text: string; yes: string; no: string; run: () => void }

interface SpiritTableProps {
  state: GameState;
  setState: React.Dispatch<React.SetStateAction<GameState | null>>;
  lan: ReturnType<typeof useLanRoom<GameState>>;
  /** This screen shows the island to everybody. Every move comes from a phone. */
  isTv: boolean;
  onTakeSeat: () => void;
  /** Out of the room, or on to a new game on this device. */
  onLeave: () => void;
  onBackHome: () => void;
}

export function SpiritTable({ state, setState, lan, isTv, onTakeSeat, onLeave, onBackHome }: SpiritTableProps) {
  const { roomId, controlledPlayerId: mySeat } = lan;
  const online = Boolean(roomId);
  const sharedBoard = Boolean(roomId && lan.lobby?.hostAsDisplay);
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  /** A phone that has the cards, while the island is on a TV. */
  const isHandheld = isPhone && sharedBoard && !isTv;
  const tvIsOn = isHandheld && (!lan.here || !lan.lobby || lan.here.includes(lan.lobby.hostClientId));

  const [showHelp, setShowHelp] = useState(false);
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [selectedPushType, setSelectedPushType] = useState<MovableTokenType>('explorer');
  const [zoomItem, setZoomItem] = useState<CardInspection | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [handOpen, setHandOpen] = useState(false);
  const [openPopover, setOpenPopover] = useState<'land' | 'chronicle' | null>(null);
  const [islandOpen, setIslandOpen] = useState(false);
  const [choicePeek, setChoicePeek] = useState(false);
  const [asking, setAsking] = useState<Question | null>(null);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('spirit-island');

  // ---------------------------------------------------------------- What this screen shows
  // With a shared island the scenes play on the TV, not on the phones.
  const showScenes = cutscenesEnabled && !isHandheld;
  const scenes = useScenes(state, showScenes ? 'here' : tvIsOn ? 'tv elsewhere' : 'never');
  const [scenePeek, setScenePeek] = useState('');
  const peeking = scenePeek !== '' && scenePeek === scenes.id;
  /** The TV still shows a scene: keep phones on the old table until it is done. */
  const tvFirst = isHandheld && scenes.busy;
  const board = peeking || (isHandheld && !tvFirst) ? state : scenes.board;
  // The table as this screen shows it. Which land and which spirit somebody looks at is always up to date.
  const shown = useMemo<GameState>(
    () => (board === state ? state : { ...board, activePlayerIndex: state.activePlayerIndex, selectedLandId: state.selectedLandId }),
    [board, state]
  );
  const catchingUp = scenes.busy && !isHandheld;
  const invaders = shown.phase === 'invader_phase';
  const news = useNews(scenes.board, { seat: mySeat, cards: !showScenes && !tvIsOn, phases: !isHandheld });
  const look = (change: (now: GameState) => GameState) => setState(now => (now ? change(now) : now));

  // ---------------------------------------------------------------- Who this device acts for
  const away = useAwaySeats(lan.here, lan.seatOwners);
  const held = online ? heldUpBy(state, away) : null;
  const [helping, setHelping] = useState<string | null>(null);
  // They are back, or somebody else is needed now.
  if (helping && helping !== held) setHelping(null);
  useEffect(() => {
    const index = state.players.findIndex(({ id }) => id === (helping ?? mySeat));
    if (index >= 0) look(now => setActivePlayerIndex(now, index));
  }, [helping]);

  const viewed = shown.players[shown.activePlayerIndex] ?? shown.players[0];
  const seat = online ? helping ?? mySeat : viewed.id;
  /** One screen for several players, so names instead of "you". */
  const shared = helping !== null || (!online && shown.players.length > 1);
  const mayTouch = (playerId: string) => !online || playerId === mySeat || playerId === helping;
  const hasSeat = !online || mySeat !== null;
  const p = shown.pending;
  const owner = ownerOf(shown);
  const mayChoose = !isTv && !tvFirst && (owner ? mayTouch(owner.id) : hasSeat);
  const holdFor = (playerId: string | null) => shown.players.find(({ id }) => id === playerId) ?? null;

  useTableTurn({ mine: online && !tvFirst && hasToAct(state, mySeat), online, name: 'Spirit Island' });

  // ---------------------------------------------------------------- Moves
  const lastMove = useRef(0);
  const move: typeof lan.mutateShared = (change, canReplay, quiet) => {
    lastMove.current = Date.now();
    return lan.mutateShared(incoming => {
      const now = restoreBoardMap(incoming);
      const next = change(now);
      return next === now ? incoming : next;
    }, canReplay, quiet);
  };

  // Spirits plan independently. Retry a choice only while its owner and phase are unchanged.
  const plan = (playerId: string, update: (now: GameState) => GameState) => {
    move(update, (original, current) => {
      if (current.turn !== original.turn || current.phase !== 'spirit_phase' || current.pending) return false;
      const before = original.players.find(player => player.id === playerId);
      const after = current.players.find(player => player.id === playerId);
      return !!before && !!after && JSON.stringify(before) === JSON.stringify(after);
    });
  };

  const step = stepKey(shown);
  const choice = `${step}.${p?.type ?? ''}`;
  // A question is off the table as soon as the game has moved on.
  if (asking && asking.about !== step && asking.about !== choice) setAsking(null);
  const lastStep = useRef(0);
  /** Moves the whole table on, once: a second tap, or a tap on another phone at the same time, must not skip a step nobody has seen. */
  const goOn = (change: (now: GameState) => GameState) => {
    if (!hasSeat || catchingUp || Date.now() - lastStep.current < STEP_GUARD_MS) return;
    lastStep.current = Date.now();
    const stillHere = (now: GameState) => stepKey(now) === step && !now.pending;
    // Another phone winning the step race already did what was tapped, so keep conflict banners quiet.
    move(now => (stillHere(now) ? change(now) : now), (_, now) => stillHere(now), true);
  };
  const stepInvaders = () => goOn(stepInvaderPhase);
  const askOrRun = (title: string, text: string | false | null, run: () => void) =>
    (text ? setAsking({ about: step, title, text, yes: 'Yes, finish', no: 'Keep going', run }) : run());
  const finishPowers = (asked = false) => askOrRun(
    shown.phase === 'fast_powers' ? 'Finish the fast powers?' : 'Finish the slow powers?',
    !asked && finishWarning(state, shared ? null : seat), () => goOn(advanceFromPowersPhase));

  const toggleReady = (playerId: string, asked = false) => {
    const player = state.players.find(({ id }) => id === playerId);
    if (!player || !mayTouch(playerId)) return;
    askOrRun('Finish playing cards?', !asked && !player.readyForNextPhase && canPlayMore(state, player) && `${shared ? `${player.name} can` : 'You can'} still play a card.`, () => {
      plan(playerId, now => togglePlayerReady(now, playerId));
      // On a shared device the next player finds their own spirit in front of them.
      const next = state.players.findIndex(({ id, readyForNextPhase }) => id !== playerId && !readyForNextPhase);
      if (!online && !player.readyForNextPhase && next >= 0) look(now => setActivePlayerIndex(now, next));
    });
  };

  // Without a room, the Invaders' steps can run by themselves: one at a time, each with time to look.
  const [autoRun, setAutoRun] = useState(false);
  useEffect(() => { if (!invaders) setAutoRun(false); }, [invaders]);
  const autoStep = autoRun && invaders && !scenes.busy && !p && !shown.winner ? step : null;
  const stepInvadersRef = useRef(stepInvaders);
  stepInvadersRef.current = stepInvaders;
  useEffect(() => {
    if (!autoStep) return;
    const timer = window.setTimeout(() => stepInvadersRef.current(), AUTO_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [autoStep]);
  const auto = online ? undefined : { on: autoRun, toggle: () => setAutoRun(on => !on) };

  useEffect(() => {
    if (p?.type !== 'push_tokens') return;
    const source = shown.lands[p.sourceLandId];
    const available = source ? pushCounts(source, p).map(({ type }) => type) : [];
    if (available.length && !available.includes(selectedPushType)) setSelectedPushType(available[0]);
  }, [p, shown.lands, selectedPushType]);
  const pendingType = p?.type;
  useEffect(() => setChoicePeek(false), [pendingType]);

  const saveNow = () => {
    saveGameToStorage(state);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1600);
  };

  // ---------------------------------------------------------------- Beginning and end
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, []);
  // Setup is only played for a game that begins now, not after a reload in the middle of the first turn.
  const [fresh] = useState(() => state.turn === 1 && state.phase === 'spirit_phase' && !state.winner && state.players.every(player => !player.growthDone));
  const setupAnim = useSetupChoreography({
    matchKey: `${state.seed ?? 'si'}-${state.boards.join('')}`, waves: SI_SETUP_WAVES, enabled: fresh && !isHandheld, settleDurationMs: 560,
  });

  // The last fight stays in sight for a moment. After a reload the result is there at once.
  const [sawEnd, setSawEnd] = useState(Boolean(state.winner));
  const [endPeek, setEndPeek] = useState(false);
  const hadFinalScene = useRef(false);
  if (Boolean(state.winner) && scenes.busy) hadFinalScene.current = true;
  const over = Boolean(state.winner) && !scenes.busy;
  useEffect(() => {
    if (!over || sawEnd) return;
    // A phone beside a TV already waited TV_LEAD_MS inside useScenes after the final scene.
    const delay = isHandheld && hadFinalScene.current ? Math.max(0, LAST_LOOK_MS - TV_LEAD_MS) : LAST_LOOK_MS;
    const timer = window.setTimeout(() => setSawEnd(true), delay);
    return () => window.clearTimeout(timer);
  }, [over, sawEnd, isHandheld]);

  // ---------------------------------------------------------------- The one line that is always in sight
  let line: Line = guideLine(shown, { seat, shared });
  if (tvFirst) line = { title: 'Look at the TV', text: 'You can go on in a moment.' };
  else if (!hasSeat && !isTv) line = { ...line, text: `${line.text} You are watching.`.trim() };

  const moments = useMoments(news, scenes.busy || setupAnim.isAnimating || Boolean(state.winner) || (isPhone && Boolean(p && mayChoose)));
  const tips = useFirstTimeTips('spirit-island');
  const hint = catchingUp || tvFirst || setupAnim.isAnimating || moments.showing || helping || !hasSeat ? null : firstTimeTip(shown, seat);
  const tip = hint && tips.isNew(hint.id) && <CoachTip key={hint.id} tips={tips} id={hint.id} title={hint.title}>{hint.text}</CoachTip>;

  // ---------------------------------------------------------------- Keyboard shortcuts
  // The handler is rebuilt every render (so it always sees fresh state) and read through a ref
  // by a single window listener.
  const hotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  hotkeyRef.current = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    // A scene has its own keys.
    if (scenes.scene && showScenes) return;

    if (setupAnim.isAnimating && (e.key === 'Escape' || e.key === ' ')) {
      e.preventDefault();
      setupAnim.skip();
      return;
    }

    const toggleDetails = (selector: string) => {
      const el = document.querySelector<HTMLDetailsElement>(selector);
      if (el) el.open = !el.open;
    };

    if (e.key === 'Escape') {
      setSheetOpen(false);
      setOpenPopover(null);
      setHandOpen(false);
      setShowHotkeys(false);
      document.querySelectorAll<HTMLDetailsElement>('.si-map-key, .si-flow-menu').forEach((d) => { d.open = false; });
      return;
    }

    if (choicePeek && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      setChoicePeek(false);
      return;
    }

    // Leave keys alone while a modal (card reader, choices, rules…) is up.
    let modalOpen = false;
    try { modalOpen = Boolean(document.querySelector('dialog:modal')); } catch { modalOpen = Boolean(document.querySelector('dialog[open]')); }
    if (modalOpen || zoomItem || showHelp) return;

    if (isTv) {
      const actions: Record<string, () => void> = {
        q: () => setShowJoin(true), f: toggleFullScreen, v: toggleCutscenes, g: () => setShowHelp(true),
        '?': () => setShowHotkeys(true), '/': () => setShowHotkeys(true),
      };
      const run = actions[e.key.toLowerCase()];
      if (run) { e.preventDefault(); run(); }
      return;
    }

    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const onActivatable = Boolean(target?.closest('button, summary, a, [role="button"], [role="tab"]'));
    const acting = shown.players.find(({ id }) => id === seat) ?? null;

    const handled = (() => {
      switch (key) {
        case 'h':
          toggleHand();
          return true;
        case 'b':
          setSheetOpen((v) => !v);
          return true;
        case 'l':
          setOpenPopover((cur) => (cur === 'land' ? null : 'land'));
          return true;
        case 'c':
          setOpenPopover((cur) => (cur === 'chronicle' ? null : 'chronicle'));
          return true;
        case 'g':
          setShowHelp((v) => !v);
          return true;
        case 'v':
          toggleCutscenes();
          return true;
        case 'k':
          toggleDetails('.si-map-key');
          return true;
        case 'm':
          toggleDetails('.si-flow-menu');
          return true;
        case '?':
        case '/':
          setShowHotkeys((v) => !v);
          return true;
        case 's':
          if (online) return false;
          saveNow();
          return true;
        case 'u':
        case 'j':
        case 'i': {
          const innate = acting && spiritInnates(acting.spiritId)[key === 'j' ? 1 : 0];
          if (!innate || p || catchingUp) return false;
          move((s) => beginUsePower(s, acting.id, 'innate', innate.id));
          return true;
        }
        case 'a':
          if (!auto || !invaders) return false;
          auto.toggle();
          return true;
        case '[':
        case ']': {
          const n = shown.players.length;
          look((s) => setActivePlayerIndex(s, (s.activePlayerIndex + (key === ']' ? 1 : n - 1)) % n));
          return true;
        }
        case ' ':
        case 'Enter': {
          // A key that is held down must not run through the whole turn.
          if (onActivatable || p || e.repeat || !acting) return false;
          if (shown.phase === 'spirit_phase') {
            if (!acting.growthDone) return false;
            toggleReady(acting.id);
          } else if (isPowersPhase(shown)) finishPowers();
          else if (invaders && shown.invaderSubPhase) stepInvaders();
          else return false;
          return true;
        }
        default:
          if (/^[1-4]$/.test(key) && Number(key) <= shown.players.length) {
            look((s) => setActivePlayerIndex(s, Number(key) - 1));
            return true;
          }
          return false;
      }
    })();
    if (handled) e.preventDefault();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => hotkeyRef.current(e);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // The hand comes up when it is time to play cards, and makes room for the island when a land has to be chosen.
  const cardTime = shown.phase === 'spirit_phase' && !p && viewed.growthDone && !viewed.readyForNextPhase && mayTouch(viewed.id);
  useEffect(() => setHandOpen(cardTime), [cardTime, viewed.id]);
  const onIsland = Boolean(p) && mayChoose;
  useEffect(() => {
    if (!onIsland) return;
    setHandOpen(false);
    setSheetOpen(false);
  }, [onIsland]);

  // The spirit board lies over the hand, which is there again afterwards.
  const handShown = handOpen && !sheetOpen;
  const toggleHand = () => {
    setSheetOpen(false);
    setHandOpen(!handShown);
  };

  const inspectPlayerCard = (playerId: string, id: string) => {
    const player = shown.players.find((each) => each.id === playerId) ?? viewed;
    const zone = cardZone(player, id);
    if (zone) setZoomItem({ kind: 'power', id, playerId: player.id, zone });
  };

  const usePower = (playerId: string, kind: 'card' | 'innate', powerId: string) => {
    if (mayTouch(playerId) && !catchingUp) move((s) => beginUsePower(s, playerId, kind, powerId));
  };

  const togglePlay = (playerId: string, id: string) => {
    if (mayTouch(playerId)) plan(playerId, (s) => togglePlayCard(s, playerId, id));
  };

  const handleHandCardAction = (playerId: string, id: string, action: HandCardAction) => {
    if (!mayTouch(playerId)) return;
    setZoomItem(null);
    if (action === 'resolve') {
      move((s) => (s.players.find((each) => each.id === playerId)?.played.includes(id) ? beginUsePower(s, playerId, 'card', id) : s));
    } else {
      const zone = action === 'play' ? 'hand' : 'played';
      plan(playerId, (s) => (s.players.find((each) => each.id === playerId)?.[zone].includes(id) ? togglePlayCard(s, playerId, id) : s));
    }
  };

  const chooseGrowth = (playerId: string, growthId: string) => {
    if (mayTouch(playerId)) plan(playerId, (s) => chooseGrowthOption(s, playerId, growthId));
  };
  const anyElement = (playerId: string) => {
    if (mayTouch(playerId)) move((s) => beginAnyElement(s, playerId));
  };
  const reclaimOne = (playerId: string) => {
    if (mayTouch(playerId)) plan(playerId, (s) => beginReclaimOne(s, playerId));
  };

  /** `told`: the button that was tapped has already said what it costs. */
  const handleLandClick = (landId: string, told = false) => {
    if (p && mayChoose && !catchingUp) {
      const choose = 'validLandIds' in p && p.validLandIds.includes(landId) ? CHOOSE_LAND[p.type] : undefined;
      if (choose) {
        const run = () => move((s) => choose(s, landId));
        const land = shortLandName(landId);
        const no = 'Pick another land';
        if (isWasted(shown, landId)) return setAsking({ about: choice, title: `${choiceLine(shown, p).title} in ${land}?`, text: `Nothing would happen in ${land}, and the power would be used up.`, yes: 'Use it anyway', no, run });
        const costs = p.type === 'blight_cascade' && !told && blightCosts(shown, landId, shared ? null : seat);
        if (costs) return setAsking({ about: choice, title: `Add Blight to ${land}?`, text: costs, yes: `Yes, ${land}`, no, run });
        return run();
      }
      if (p.type === 'push_tokens') {
        const source = shown.lands[p.sourceLandId];
        const available = source?.adjacentLandIds.includes(landId) ? pushCounts(source, p).map(({ type }) => type) : [];
        const type = available.includes(selectedPushType) ? selectedPushType : available[0];
        if (type) return move((s) => pushOneToken(s, type, landId));
      }
      if (p.type === 'gather_tokens' && shown.lands[p.targetLandId]?.adjacentLandIds.includes(landId)) {
        const type = p.allowedTypes.find((each) => countMovable(shown.lands[landId], each) > 0);
        if (type) return move((s) => gatherOneToken(s, landId, type));
      }
    }
    look((s) => setSelectedLand(s, landId));
  };

  const mapChoice = (
    <MapChoice
      state={shown}
      selectedPushType={selectedPushType}
      onSelectPushType={setSelectedPushType}
      onSelectPresenceTrack={(track) => move((s) => selectPresenceTrack(s, track))}
      onToggleShadowsReach={() => move((s) => toggleShadowsReach(s))}
      onCancelTarget={() => move((s) => cancelPendingTargeting(s))}
      onSkipLand={() => move((s) => chooseEffectLand(s, ''))}
      onFinishPush={() => move((s) => finishPushTokens(s))}
      onGatherOne={(landId, type) => move((s) => gatherOneToken(s, landId, type))}
      onFinishGather={() => move((s) => finishGatherTokens(s))}
      onInspect={setZoomItem}
    />
  );

  const inviteUrl = sharedBoard && roomId ? buildJackboxJoinUrl({ gameType: 'spirit-island', roomId }) : undefined;
  const menuProps = {
    state,
    lanRoomId: roomId,
    lanConnected: lan.connected,
    lanClientsCount: lan.clientsCount,
    savedToast,
    inviteUrl,
    onSaveGame: online ? undefined : saveNow,
    onShowHelp: () => setShowHelp(true),
    onShowHotkeys: isTouch ? undefined : () => setShowHotkeys(true),
    cutscenesEnabled,
    onToggleCutscenes: isHandheld ? undefined : toggleCutscenes,
    onNewGame: onLeave,
    onBackHome,
  };

  const tvTable = isTv && roomId && (
    <SpiritTvTable
      state={shown}
      roomId={roomId}
      connected={lan.connected}
      heldBy={holdFor(held)}
      showJoin={showJoin}
      onShowJoin={setShowJoin}
      menu={<SteamGameMenu {...menuProps} />}
      toast={<SetupStageToast setup={setupAnim} />}
      board={
        <IslandMap
          fromAfar
          state={shown}
          setupAnim={setupAnim}
          onLandClick={(landId) => {
            look((s) => setSelectedLand(s, landId));
            setOpenPopover('land');
          }}
        />
      }
      drawer={openPopover === 'land' && (
        <LandDrawer
          state={shown}
          onClose={() => {
            setOpenPopover(null);
            look((s) => ({ ...s, selectedLandId: null }));
          }}
        />
      )}
    />
  );

  const phoneTable = isPhone && !isTv && (
    <SpiritPhoneTable
      handheld={isHandheld}
      state={shown}
      seatId={seat}
      you={shared ? null : seat}
      online={online}
      line={line}
      mayChoose={mayChoose}
      wait={scenes.busy}
      onStopHelping={helping ? () => setHelping(null) : undefined}
      onTakeSeat={hasSeat ? undefined : onTakeSeat}
      tip={tip}
      menu={<SteamGameMenu {...menuProps} />}
      onRules={() => setShowHelp(true)}
      toast={<SetupStageToast setup={setupAnim} />}
      board={(stage, onTapLand) => (
        <IslandMap
          state={shown}
          setupAnim={setupAnim}
          suppressTargetHighlight={!mayChoose}
          onLandClick={onTapLand}
          phoneStage={stage}
        />
      )}
      peeking={choicePeek}
      onEndPeek={() => setChoicePeek(false)}
      pushType={selectedPushType}
      onPushType={setSelectedPushType}
      onSelectLand={(landId) => look((s) => setSelectedLand(s, landId))}
      onConfirmLand={(landId) => handleLandClick(landId, true)}
      onGather={(landId, type) => move((s) => gatherOneToken(s, landId, type))}
      onTrack={(track) => move((s) => selectPresenceTrack(s, track))}
      onShadowsReach={() => move((s) => toggleShadowsReach(s))}
      onCancelTarget={() => move((s) => cancelPendingTargeting(s))}
      onSkipLand={() => move((s) => chooseEffectLand(s, ''))}
      onFinishPush={() => move((s) => finishPushTokens(s))}
      onFinishGather={() => move((s) => finishGatherTokens(s))}
      onInspect={setZoomItem}
      onInspectCard={inspectPlayerCard}
      onSelectPlayer={(idx) => look((s) => setActivePlayerIndex(s, idx))}
      onGrowth={chooseGrowth}
      onReady={(pid) => toggleReady(pid, true)}
      onFinishPowers={() => finishPowers(true)}
      onStepInvader={stepInvaders}
      auto={auto}
      onInnate={(pid, innateId) => usePower(pid, 'innate', innateId)}
      onAnyElement={anyElement}
      onRitual={() => move((s) => beginRitual(s))}
      onCardAction={handleHandCardAction}
      onReclaimOne={reclaimOne}
    />
  );

  const cornerPositions = cornerPositionsFor(shown.players.length);
  /** The older panels take the seat of this device, or null when it plays for everybody. */
  const controlled = online ? seat ?? '__none__' : null;

  return (
    <div className={`app-shell si-game si-steam${isTv ? ' is-tv' : isPhone ? ' is-phone' : ''}`}>
      {!isPhone && !isTv && <SetupStageToast setup={setupAnim} />}

      {online && lan.error && (
        <p role="alert" className="room-action-error si-room-error">
          {lan.error}
        </p>
      )}
      <ConnectionNote connected={!online || lan.connected} unsent={lan.unsent} />
      {!isTv && !helping && <AwayNote lan={lan} seats={state.players} waitingFor={held} onDecide={mySeat ? setHelping : undefined} />}
      {moments.banner}

      {tvTable || phoneTable || (<>
      {/* Full-Bleed Ocean Canvas + Island Map + 4-Corner Spirit Hubs (Handelabra Steam UI) */}
      <main id="si-table-island" className="si-ocean-stage" aria-label="Spirit Island tabletop">
        {/* Full-Bleed Island Map */}
        <div className={`si-ocean-map-wrap ${setupAnim.waveClass('board', 'slide')}`}>
          <div className="map-viewport">
            <IslandMap
              state={shown}
              setupAnim={setupAnim}
              suppressTargetHighlight={!mayChoose}
              onLandClick={(landId) => {
                handleLandClick(landId);
                if (!p) setOpenPopover('land');
              }}
            />
          </div>
        </div>

        {/* All 1-4 Spirits in the Ocean Corners — Teammates' Cards, Elements & Innates Visible! */}
        {shown.players.map((player, idx) => (
          <SpiritCornerHub
            key={player.id}
            state={shown}
            player={player}
            playerIndex={idx}
            position={cornerPositions[idx] ?? 'pos-tl'}
            isActive={idx === shown.activePlayerIndex}
            handOpen={handShown && idx === shown.activePlayerIndex}
            mayGrow={online || idx === shown.activePlayerIndex}
            readOnly={!mayTouch(player.id)}
            onActivate={(i) => look((s) => setActivePlayerIndex(s, i))}
            onOpenSheet={(i) => {
              look((s) => setActivePlayerIndex(s, i));
              setSheetOpen(true);
            }}
            onOpenHand={(i) => {
              // Pressing the Hand button again hides this spirit's hand.
              if (handShown && i === shown.activePlayerIndex) {
                setHandOpen(false);
                return;
              }
              look((s) => setActivePlayerIndex(s, i));
              setSheetOpen(false);
              setHandOpen(true);
            }}
            onChooseGrowth={(pid, gid) => {
              look((s) => setActivePlayerIndex(s, idx));
              chooseGrowth(pid, gid);
            }}
            onTogglePlayCard={togglePlay}
            onBeginUsePower={usePower}
            onZoomPower={inspectPlayerCard}
            onAnyElement={anyElement}
            setupClassName={setupAnim.waveClass('presence', 'drop')}
            setupStyle={setupAnim.itemStyle('presence', idx, 110)}
          />
        ))}

        {/* Left Edge Vine-Bordered Turn Guidance Ribbon */}
        <SteamLeftRibbon
          line={line}
          choice={mayChoose && mapChoice}
          calling={Boolean(p) && mayChoose && !catchingUp}
          onStopHelping={helping ? () => setHelping(null) : undefined}
          tip={tip}
          setupClassName={setupAnim.waveClass('hand', 'slide')}
        />

        {/* Right Edge Floating Phase Action Button + Show/Hide Hand */}
        <SteamRightFlowDock
          state={shown}
          player={online ? shown.players.find(({ id }) => id === seat) ?? null : viewed}
          shared={shared}
          wait={catchingUp}
          handOpen={handShown}
          onToggleHand={toggleHand}
          onToggleReady={toggleReady}
          onFinishPowers={() => finishPowers()}
          onStepInvader={stepInvaders}
          auto={auto}
          onRitual={() => move((s) => beginRitual(s))}
          onTakeSeat={onTakeSeat}
          setupClassName={setupAnim.waveClass('hand', 'slide')}
        />

        {/* On-Demand Floating Land Inspector / Chronicle Popovers */}
        {openPopover === 'land' && (
          <LandDrawer state={shown} onClose={() => setOpenPopover(null)} />
        )}
        {openPopover === 'chronicle' && (
          <LogDrawer state={shown} onClose={() => setOpenPopover(null)} />
        )}
      </main>

      {/* Slim Bottom Parchment Game-Flow Bar (si_0.jpg, si_2.jpg, si_5.jpg) */}
      <SteamFlowBar
        {...menuProps}
        state={shown}
        openPopover={openPopover}
        onTogglePopover={(pop) => setOpenPopover((cur) => (cur === pop ? null : pop))}
        onOpenIsland={() => setIslandOpen(true)}
        flowClassName={setupAnim.waveClass('flow', 'slide')}
        invadersClassName={setupAnim.waveClass('flow', 'deal')}
      />

      {islandOpen && <IslandSheet state={shown} onClose={() => setIslandOpen(false)} onInspect={setZoomItem}
        onLand={(landId) => { setIslandOpen(false); look((s) => setSelectedLand(s, landId)); setOpenPopover('land'); }} />}

      {/* Expandable Full Parchment Spirit Board Overlay (si_3.jpg) */}
      {sheetOpen && (
        <SpiritSheetOverlay
          state={shown}
          playerIndex={shown.activePlayerIndex}
          controlledPlayerId={controlled}
          onSelectPlayer={(idx) => look((s) => setActivePlayerIndex(s, idx))}
          onChooseGrowth={chooseGrowth}
          onSelectPresenceTrack={(track) => {
            if (mayChoose) move((s) => selectPresenceTrack(s, track));
          }}
          onBeginUsePower={usePower}
          onOpenHand={toggleHand}
          onClose={() => setSheetOpen(false)}
        />
      )}

      {/* Toggleable Bottom Fanned Hand Drawer (si_3.jpg) */}
      {handShown && (
        <SteamHandDrawer
          state={shown}
          player={viewed}
          controlledPlayerId={controlled}
          onSelectPlayer={(idx) => look((s) => setActivePlayerIndex(s, idx))}
          onTogglePlayCard={togglePlay}
          onBeginUsePower={usePower}
          onReclaimOne={reclaimOne}
          onZoomCard={(id) => inspectPlayerCard(viewed.id, id)}
          onOpenSheet={(idx) => {
            look((s) => setActivePlayerIndex(s, idx));
            setSheetOpen(true);
          }}
          onClose={() => setHandOpen(false)}
        />
      )}
      </>)}

      {mayChoose && !catchingUp && !choicePeek && (
        <DialogPeekContext.Provider value={() => setChoicePeek(true)}>
        <PendingActionModal
          state={shown}
          shared={shared}
          onChoosePowerDeck={(deck) => move((s) => choosePowerDeck(s, deck))}
          onDraftPowerCard={(cid) => move((s) => draftPowerCard(s, cid))}
          onForgetPowerCard={(cid) => move((s) => forgetPowerCard(s, cid))}
          onSelectReclaimOne={(cid) => move((s) => selectReclaimOneCard(s, cid))}
          onConfirmSpiritTarget={(targetPid) => move((s) => confirmPowerTarget(s, targetPid))}
          onCancelTarget={() => move((s) => cancelPendingTargeting(s))}
          onChooseOption={(optId) => move((s) => selectChooseOption(s, optId))}
          onToggleElement={(el) => move((s) => toggleChooseElement(s, el))}
          onConfirmElements={() => move((s) => confirmChooseElements(s))}
          onCancelElements={() => move((s) => cancelAnyElement(s))}
          onAssignDamage={(unitId, amount) => move((s) => assignDamageToUnit(s, unitId, amount))}
          onAutoDamage={() => move((s) => autoOptimizeRemainingDamage(s))}
          onChooseRepeatCard={(cid) => move((s) => chooseRepeatPowerCard(s, cid))}
          onSkipRepeat={() => move((s) => skipRepeatPower(s))}
          onZoomCard={(id, choices) => setZoomItem({ kind: 'power', id, choices })}
          onInspect={setZoomItem}
        />
        </DialogPeekContext.Provider>
      )}
      {choicePeek && !isPhone && p && (
        <div className="si-clash-peek-bar">
          <button type="button" className="si-clash-btn is-primary" onClick={() => setChoicePeek(false)}>
            Return to Choice <kbd className="si-kbd">P</kbd>
          </button>
        </div>
      )}

      {asking && (
        <AskFirst title={asking.title} yes={asking.yes} no={asking.no} theme="forest"
          onYes={() => { setAsking(null); asking.run(); }} onNo={() => setAsking(null)}>
          {asking.text}
        </AskFirst>
      )}

      {scenes.scene && showScenes && (
        <SceneWindow
          scene={scenes.scene} id={scenes.id} state={state} seat={shared || isTv ? null : seat} screen={isTv ? 'tv' : isPhone ? 'phone' : 'laptop'}
          peeking={peeking} onPeek={() => setScenePeek(peeking ? '' : scenes.id)} onTurnOff={() => setCutscenesEnabled(false)} onClose={scenes.close}
        />
      )}

      {over && sawEnd && (
        <EndGameOverlay state={state} tv={isTv} peeking={endPeek} onPeek={setEndPeek}
          next={<NextGame lan={lan} seats={state.players} onLocal={onLeave} theme="forest" tv={isTv} />} />
      )}

      <RulesHelpModal open={showHelp} state={state} onClose={() => setShowHelp(false)} />

      {showHotkeys && (
        <TableDialog label="Keyboard shortcuts" maxWidth={420} onDismiss={() => setShowHotkeys(false)}>
          <h2 className="modal-title">Keyboard Shortcuts</h2>
          <div className="si-hotkey-sheet">
            {(isTv ? TV_HOTKEYS : HOTKEYS).map(([keys, label]) => (
              <React.Fragment key={label}>
                <span>{keys.map((k) => <kbd key={k} style={{ marginRight: 4 }}>{k}</kbd>)}</span>
                <span>{label}</span>
              </React.Fragment>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowHotkeys(false)}>Got it</button>
          </div>
        </TableDialog>
      )}

      {zoomItem && <CardReader item={zoomItem} state={shown} canControl={mayTouch}
        onClose={() => setZoomItem(null)} onChange={setZoomItem} onCardAction={handleHandCardAction} />}
    </div>
  );
}
