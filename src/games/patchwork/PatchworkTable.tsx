import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, BookOpen, FlipHorizontal2, Keyboard, Map as MapIcon, Maximize2, RotateCw, Scissors, ScrollText, Shirt, Sparkles, UserPlus, X } from 'lucide-react';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, TurnCall, TurnContext, useBackToTurn, useFirstTimeTips, useFreshScreen, useMatchMemory } from '../../hub/partyCoach';
import { AwayNote, ConnectionNote, Moment, TurnLine, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone } from '../../hub/useViewport';
import { personOf } from '../../hub/words';
import { playComputerStep } from './ai';
import { automaCardFace, PATCHWORK_ASSETS } from './assets';
import { AutomaPanel } from './AutomaPanel';
import { LEATHER_PATCH_SPACES, LEATHER_PATCH_VISUAL, PATCH_BY_ID, STARTING_BUTTONS, TRACK_LAST_SPACE } from './data';
import { applyAction, canPlaceCells, countEmptySpaces, getAdvancePreview, getAvailablePatches, getOpponentId, isAutomaSeat, transformCells } from './engine';
import { PATCHWORK_GUIDE } from './guide';
import { PatchTileArt } from './PatchTileArt';
import { PatchworkHelpCard, type HelpTarget } from './PatchworkHelpCard';
import { PatchworkMarket } from './PatchworkMarket';
import { SeatHead, SeatTabs, tokenOf } from './PatchworkSeat';
import { centeredOn, insideCloth, tryOut, turned, type Placing, type Spot } from './placing';
import { QuiltBoard, type Ghost } from './QuiltBoard';
import { SpiralTimeBoard } from './SpiralTimeBoard';
import { beatsOf, storyMs } from './story';
import { actingId, advanceNote, count, finalRows, freeNote, goesAgain, logText, newsFor, nowText, patchText, sceneText, tieText, whyAgain } from './tell';
import type { TrackProps } from './track';
import { TrackStrip } from './TrackStrip';
import type { PatchworkAction, PatchworkState, PlayerId } from './types';
import { useStory } from './useStory';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2', '3'], label: 'Try one of the three patches on your cloth' },
  { keys: ['←', '↑', '↓', '→'], label: 'Move the patch' },
  { keys: ['R', 'F'], label: 'Turn the patch, or flip it over' },
  { keys: ['Enter'], label: 'Stitch it where it lies' },
  { keys: ['A'], label: 'Advance and collect buttons' },
  { keys: ['Esc'], label: 'Put the patch back, or close' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['P'], label: 'Look at the board while a pop-up is open' },
  { keys: ['?'], label: 'This list' },
];

/** Each line stays long enough to be read. */
const SETUP_LINE_MS = 1100;
const SETUP_WAVES = [
  { id: 'cloth', label: 'Everybody gets a cloth and 5 buttons', delayMs: 0 },
  { id: 'track', label: 'Five free patches lie on the track', delayMs: SETUP_LINE_MS },
  { id: 'market', label: 'All other patches are laid out in a row', delayMs: 2 * SETUP_LINE_MS },
];

/** A computer player thinks for a moment when its turn begins, and longer when it goes again. */
const THINK_MS = 1700;
const THINK_AGAIN_MS = 2600;
/** Several people share a device: whoever has moved sees what came of it, before the next cloth is shown. */
const SEE_RESULT_MS = 1100;
/** The finger was already on its way to what was there before. */
const SETTLE_MS = 650;
const CALL_MS = 1200;
/** "Nora starts!" and "You are at the end!" are read first. Then comes a tip, or the next move of the computer. */
const MOMENT_MS = 5000;

const SEATS: readonly PlayerId[] = ['p1', 'p2'];
const ONE_SQUARE: Array<[number, number]> = [[0, 0]];

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

/** Handlers that stay the same functions, so that a cloth is drawn again only when something on it has changed. */
function useHandlers<T extends Record<string, (...args: never[]) => void>>(latest: T): T {
  const now = useRef(latest);
  useLayoutEffect(() => { now.current = latest; });
  return useRef(Object.fromEntries(Object.keys(latest).map((name) => [name, (...args: never[]) => now.current[name](...args)])) as T).current;
}

interface PatchworkTableProps {
  state: PatchworkState;
  lan: ReturnType<typeof useLanRoom<PatchworkState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const PatchworkTable: React.FC<PatchworkTableProps> = ({ state, lan, onNewGame, onBackHome, onSit }) => {
  const isPhone = useIsPhone();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('patchwork');
  const tips = useFirstTimeTips('patchwork');
  const { players, seed, pendingPrompt } = state;
  const playing = state.phase === 'playing';
  const acting = actingId(state);
  /** At the last space already, while the other one plays on. */
  const atEnd = SEATS.find((id) => players[id].timePos >= TRACK_LAST_SPACE);

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = SEATS.filter((id) => !players[id].ai || players[id].standIn);
  const shared = !online && people.length === 2;
  const [holder, setHolder] = useState(acting);
  const meId = online ? (lan.controlledPlayerId as PlayerId | null) : shared ? holder : people[0] ?? null;
  const me = meId && players[meId];
  /** "You" is only clear on a device of one's own. */
  const youId = shared ? null : meId;
  const nameOf = (id: PlayerId) => (id === youId ? 'You' : players[id].name);
  const myTurn = playing && acting === meId && !players[acting].ai;

  const [inspect, setInspect] = useState<HelpTarget | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const covered = Boolean(inspect || logOpen || hotkeysOpen);
  useBackToTurn(() => { setInspect(null); setLogOpen(false); setHotkeysOpen(false); });

  // ---- What is told right now ----
  const fresh = state.turn === 1;
  const setupAnim = useSetupChoreography({ matchKey: String(seed), waves: SETUP_WAVES, enabled: fresh, settleDurationMs: SETUP_LINE_MS });
  // It begins after the first drawing. A second one right away keeps the finished table from showing for a moment.
  const [, drawAgain] = useState(false);
  useLayoutEffect(() => drawAgain(true), []);
  // A multi-turn catch-up resets glide positions so dozens of old patches do not fly across the table at once.
  const placedCount = players.p1.placedPatches.length + players.p2.placedPatches.length;
  const [glide, setGlide] = useState({ turn: state.turn, placed: placedCount, round: 0 });
  if (state.turn !== glide.turn || placedCount !== glide.placed) {
    const jump = state.turn > glide.turn + 1 || state.turn < glide.turn || placedCount > glide.placed + 1 || placedCount < glide.placed;
    setGlide({ turn: state.turn, placed: placedCount, round: jump ? glide.round + 1 : glide.round });
  }
  const story = useStory(state, { meId: youId, scenes: cutscenesEnabled, hold: covered });
  const { beat } = story;
  const catchingUp = Boolean(beat && !beat.say);
  const scene = cutscenesEnabled ? beat?.scene : undefined;
  /** This player can decide something, and has seen what came before. */
  const ready = myTurn && !beat && !setupAnim.isAnimating;
  useTableTurn({ mine: ready || (myTurn && covered), online, name: 'Patchwork' });

  const passOn = shared && playing && !beat && acting !== holder;
  useEffect(() => {
    if (!passOn) return;
    const timer = window.setTimeout(() => setHolder(acting), SEE_RESULT_MS);
    return () => window.clearTimeout(timer);
  }, [passOn, acting]);

  // ---- What is chosen on this screen ----
  const free = ready && pendingPrompt !== null;
  const [viewing, setViewing] = useChoice<PlayerId | 'track' | null>(`${holder} ${pendingPrompt?.playerId === meId ? pendingPrompt.trackSpace : ''}`, null);
  const home = meId ?? 'p1';
  const view = viewing ?? home;
  const [placing, setPlacing] = useChoice<Placing | null>(String(meId), null);
  const [freeSpot, setFreeSpot] = useChoice<Spot | null>(`${state.turn} ${pendingPrompt?.trackSpace}`, null);
  const [calling, setCalling] = useState<'market' | 'cloth' | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  useEffect(() => {
    if (!calling) return;
    const timer = window.setTimeout(() => setCalling(null), CALL_MS);
    return () => window.clearTimeout(timer);
  }, [calling]);

  const offers = useMemo(() => getAvailablePatches(state, home), [state, home]);
  /** There is a turn to come, now or later. */
  const goesOn = Boolean(me && playing && me.timePos < TRACK_LAST_SPACE);
  /** Gone by itself when somebody else has bought the patch. */
  const chosen = goesOn && !free ? offers.find((o) => o.patch.id === placing?.patchId) ?? null : null;
  const patch = chosen?.patch ?? null;
  const cells = useMemo(() => (free ? ONE_SQUARE : patch && placing ? transformCells(patch.cells, placing.rotation, placing.flipped) : null), [free, patch, placing]);
  const spot = free ? freeSpot : placing;
  const fits = Boolean(me && cells && spot && canPlaceCells(me.grid, cells, spot.row, spot.col));
  const ghost = useMemo<Ghost | null>(() => (cells && spot
    ? { row: spot.row, col: spot.col, cells, fits, leather: free, patch: patch ?? { ...LEATHER_PATCH_VISUAL, buttonIncome: 0 } }
    : null), [cells, spot, fits, free, patch]);

  // ---- Moves ----
  const act = (action: PatchworkAction) => lan.mutateShared(
    // The turn may be over by the time this arrives: then it must not move for somebody else.
    (now) => (actingId(now) === meId && !now.players[meId].ai ? applyAction(now, action) : now),
    (then, now) => now.turn === then.turn && now.pendingPrompt?.trackSpace === then.pendingPrompt?.trackSpace,
  );
  const canStitch = ready && fits && (free || Boolean(chosen?.isLegal));
  const stitch = () => {
    if (!canStitch || !meId || !spot) return;
    if (free) act({ type: 'PLACE_LEATHER', playerId: meId, row: spot.row, col: spot.col });
    else if (chosen && placing) act({ type: 'BUY_PATCH', playerId: meId, circleIndex: chosen.circleIndex, rotation: placing.rotation, flipped: placing.flipped, row: spot.row, col: spot.col });
    setPlacing(null);
  };
  const advance = () => { if (ready && !free && meId) act({ type: 'ADVANCE', playerId: meId }); };

  const pick = (patchId: string) => {
    if (free) return setCalling('cloth');
    if (!me || !goesOn) return setInspect({ kind: 'patch', patchId });
    setPlacing(chosen?.patch.id === patchId ? null : tryOut(me.grid, PATCH_BY_ID[patchId]));
    setViewing(null);
  };
  const cloth = useRef<HTMLElement>(null);
  const pull = (patchId: string, x: number, y: number) => {
    if (!me || !goesOn || free) return;
    setViewing(null);
    const patch = PATCH_BY_ID[patchId];
    const now = placing?.patchId === patchId ? placing : tryOut(me.grid, patch);
    const box = cloth.current?.querySelector('.pw-squares')?.getBoundingClientRect();
    const under = box && { row: Math.floor(((y - box.y) / box.height) * 9), col: Math.floor(((x - box.x) / box.width) * 9) };
    setPlacing(under ? { ...now, beyond: undefined, ...centeredOn(transformCells(patch.cells, now.rotation, now.flipped), under) } : now);
  };
  const turn = (change: Partial<Pick<Placing, 'rotation' | 'flipped'>>) => { if (chosen && placing) setPlacing(turned(chosen.patch, placing, change)); };
  const rotate = () => { if (placing) turn({ rotation: ((placing.rotation + 1) % 4) as Placing['rotation'] }); };
  const flip = () => { if (placing) turn({ flipped: !placing.flipped }); };
  const moveTo = (to: Spot) => {
    if (free) setFreeSpot(insideCloth(ONE_SQUARE, to));
    else if (cells && placing) setPlacing({ ...placing, beyond: undefined, ...insideCloth(cells, to) });
  };
  const onSquare = (at: Spot) => {
    if (free) setFreeSpot(at);
    else if (cells) moveTo(centeredOn(cells, at));
    else if (goesOn) setCalling('market');
  };
  const on = useHandlers({
    pick, pull, moveTo, onSquare, rotate, hover: (patchId: string | null) => setHovered(patchId),
    showPatch: (patchId: string) => setInspect({ kind: 'patch', patchId }), showAutoma: () => setInspect({ kind: 'automa' }),
  });

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const { mutateShared, runsComputers } = lan;
  const computerMoves = playing && players[acting].ai && runsComputers && !setupAnim.isAnimating && (online || (!beat && !covered));
  const told = useRef({ state, until: 0 });
  useEffect(() => {
    if (told.current.state !== state) told.current = { state, until: Date.now() + storyMs(beatsOf(told.current.state, state)) };
    if (!computerMoves) return;
    // In a room, everybody else still watches the last move.
    const rest = online ? Math.max(0, told.current.until - Date.now()) : 0;
    const again = goesAgain(state);
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared(playComputerStep, undefined, true);
    }, rest + (state.turn === 1 || (atEnd && !again) ? MOMENT_MS : again ? THINK_AGAIN_MS : THINK_MS));
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, online, atEnd, mutateShared]);

  // ---- The big moments ----
  const [begun, setBegun] = useMatchMemory('patchwork.begun', seed, !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  const [tipsDue, setTipsDue] = useState(!fresh);
  useEffect(() => {
    if (tipsDue || setupAnim.isAnimating) return;
    const timer = window.setTimeout(() => setTipsDue(true), MOMENT_MS);
    return () => window.clearTimeout(timer);
  }, [tipsDue, setupAnim.isAnimating]);
  const [countSeen, setCountSeen] = useMatchMemory('patchwork.counted', seed, false);
  const counted = !playing && countSeen;
  const countRef = useRef<HTMLDivElement>(null);
  const setCountSeenRef = useRef(setCountSeen);
  setCountSeenRef.current = setCountSeen;
  const countShowing = !playing && !beat;
  useEffect(() => {
    if (!countShowing || counted) return;
    const root = countRef.current;
    if (!root) return;
    const check = () => {
      if (root.querySelector('.fc-root[data-over]')) setCountSeenRef.current(true);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-over'] });
    return () => observer.disconnect();
  }, [countShowing, counted]);
  /** Nothing gives the winner away before the points are counted. */
  const log = counted ? state.log : state.log.filter((entry) => entry.tone !== 'victory');

  const rowKey = `${ready} ${free} ${Boolean(chosen)} ${state.turn}`;
  const [rowChange, setRowChange] = useState({ key: rowKey, n: 0 });
  if (rowKey !== rowChange.key) setRowChange({ key: rowKey, n: rowChange.n + 1 });
  const freshRow = useFreshScreen(String(rowChange.n), SETTLE_MS);
  const isFresh = Boolean(freshRow['data-fresh']);

  // ---- Keyboard ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey || e.repeat && !e.key.startsWith('Arrow')) return;
      // Pop-ups and dialogs of the hub have their own keys.
      if (scene || hotkeysOpen || document.querySelector('dialog[open]') || (!playing && !counted)) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        if (inspect) setInspect(null);
        else if (logOpen) setLogOpen(false);
        else if (free ? freeSpot : chosen) { setPlacing(null); setFreeSpot(null); }
        else setViewing(null);
        return;
      }
      if (key === '?') return setHotkeysOpen(true);
      if (key === 'g') return setInspect(inspect ? null : { kind: 'rules' });
      if (key === 'l') return setLogOpen(!logOpen);
      if (covered || !playing) return;
      const offer = offers[Number(key) - 1];
      if (offer) pick(offer.patch.id);
      else if (key === 'a' && !chosen && !isFresh) advance();
      else if (key === 'r') rotate();
      else if (key === 'f') flip();
      else if (key.startsWith('arrow') && cells) {
        e.preventDefault();
        const [rows, cols] = { arrowup: [-1, 0], arrowdown: [1, 0], arrowleft: [0, -1], arrowright: [0, 1] }[key] ?? [0, 0];
        moveTo(spot ? { row: spot.row + rows, col: spot.col + cols } : { row: 4, col: 4 });
      } else if (key === 'enter' && canStitch && !isFresh) {
        const button = e.target instanceof Element ? e.target.closest('button, a, summary') : null;
        if (button && !button.matches('.pw-pick, .pw-turn')) return;
        e.preventDefault();
        stitch();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // ---- The parts of the table ----
  const other = getOpponentId(home);
  const away = view !== home;
  const hostSeat = online ? SEATS.find((id) => lan.seatOwners[id] === lan.lobby?.hostClientId) : undefined;
  const pausedForHost = online && !meId && playing && players[acting].ai && !lan.runsComputers && lan.hostGone;
  const now = setupAnim.isAnimating ? 'The table is being laid.'
    : catchingUp ? 'Catching up with the table.'
    : pausedForHost ? `Paused: waiting for ${hostSeat ? players[hostSeat].name : 'the host'} to return.`
    : beat?.say ? logText(beat.say, youId)
    : nowText({
      state, meId, shared, counted,
      placing: free ? { free, fits: freeSpot && fits, short: 0, anywhere: true }
        : chosen && me ? { free, fits, short: chosen.patch.buttonCost - me.buttons, anywhere: chosen.canFit } : null,
    });
  const news = catchingUp ? 'Several moves happened while you were away.'
    : pausedForHost ? `Tap “Take a seat” to play on for ${players[acting].name}.`
    : beat || counted || setupAnim.isAnimating ? null
    : chosen ? `${chosen.patch.name}: ${patchText(chosen.patch)}`
    : free ? (freeSpot ? null : freeNote(state))
    : fresh ? `${state.automa ? 'You' : 'Both'} start with ${STARTING_BUTTONS} buttons.`
    // Whoever only watches, or shares this device, has seen all the rest.
    : (ready && whyAgain(state, youId)) || (youId ? newsFor(log, youId, youId) : newsFor(log, null, null)[0]);
  const table = useRef<HTMLDivElement>(null);
  const line = (
    <TurnLine theme="burgundy" className="pw-line" mine={ready} last={news}>
      {now}
    </TurnLine>
  );
  const notes = (
    <div className="pw-notes">
      {online && <ConnectionNote connected={lan.connected} unsent={lan.unsent} />}
      <AwayNote
        lan={lan} seats={SEATS.map((id) => players[id])} waitingFor={playing ? acting : null}
        onStandIn={(id, on) => mutateShared((now) => applyAction(now, { type: 'STAND_IN', playerId: id as PlayerId, on }), () => true, true)}
      />
      {lan.error && (
        <div className="tc-note pw-lan-err" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <p>{lan.error}</p>
          <button type="button" onClick={() => lan.setError(null)}>Got it</button>
        </div>
      )}
    </div>
  );

  const showCloth = <button type="button" className="pw-btn" onClick={() => setViewing(null)}><Shirt size={18} aria-hidden="true" /> {shared || !me ? 'Back' : 'Your cloth'}</button>;
  const showTrack = isPhone && <button type="button" className="pw-btn" onClick={() => setViewing('track')}><MapIcon size={18} aria-hidden="true" /> Track</button>;
  const stitchButton = (
    <button type="button" className="pw-btn is-go" disabled={!canStitch} onClick={stitch} aria-label={free ? 'Stitch' : `Stitch for ${count(chosen?.patch.buttonCost ?? 0, 'button')}`}>
      <span>Stitch</span>{chosen && <small><img src={PATCHWORK_ASSETS.tokens.button1} alt="" /> {chosen.patch.buttonCost}</small>}
    </button>
  );
  const move = ready && !free && meId ? getAdvancePreview(state, meId) : null;
  const actions = (
    <div className="pw-act" {...freshRow}>
      {free ? (
        <>
          <p><img src={PATCHWORK_ASSETS.tokens.leatherPatch} alt="" /> {freeSpot && fits ? 'Or tap another square.' : '1 square, for free'}</p>
          {away ? showCloth : stitchButton}
        </>
      ) : chosen ? (
        <>
          <button type="button" className="pw-btn" onClick={() => setPlacing(null)}><X size={18} aria-hidden="true" /> Put back</button>
          <button type="button" className="pw-btn pw-turn" onClick={rotate}><RotateCw size={18} aria-hidden="true" /> Rotate</button>
          <button type="button" className="pw-btn pw-turn" onClick={flip}><FlipHorizontal2 size={18} aria-hidden="true" /> Flip</button>
          {away ? showCloth : stitchButton}
        </>
      ) : (
        <>
          {move ? (
            <button type="button" className="pw-btn is-go is-advance" onClick={advance}>
              <span>Advance for {count(move.steps, 'button')}</span><small>{advanceNote(move, players[other].name)}</small>
            </button>
          ) : playing && onSit ? (
            <button type="button" className="pw-btn is-sit" onClick={onSit}><UserPlus size={18} aria-hidden="true" /> Take a seat</button>
          ) : (
            <p>
              {catchingUp ? 'Catching up…'
                : !playing || setupAnim.isAnimating || (beat && beat.id === meId) ? ''
                : shared ? (acting === holder ? '' : `Pass it to ${players[acting].name}.`)
                : goesOn ? 'You can try a patch on your cloth.' : ''}
            </p>
          )}
          {away ? showCloth : showTrack || (move && offers.some((o) => o.isLegal) && <p className="pw-or">or tap a patch</p>)}
        </>
      )}
    </div>
  );

  const pathOf = (hovered && offers.find((o) => o.patch.id === hovered)) || chosen;
  const at = { p1: story.spaceOf('p1'), p2: story.spaceOf('p2') };
  const reached = Math.max(at.p1, at.p2);
  /** A free patch lies on its square until the token gets there. */
  const taken = useMemo(() => state.claimedLeatherSpaces.filter((space) => space <= reached), [state.claimedLeatherSpaces, reached]);
  /** The Automa gets the 7 by 7 when its token is there. */
  const mark = state.events.find((e) => e.kind === 'automa-bonus');
  const marker = state.automa?.bonusMarkerSpace ?? (mark?.kind === 'automa-bonus' && at.p2 < mark.markerSpace ? mark.markerSpace : null);
  const sevenBy = marker === null || !mark ? state.sevenBySevenClaimedBy : null;
  const track: TrackProps = {
    at, walker: beat?.id ?? null, top: state.topTokenPlayerId, claimed: taken, marker, bubble: beat?.bubble,
    path: beat || !goesOn ? null : pathOf ? { by: home, move: pathOf.preview } : move && { by: home, move },
  };
  const bigTrack = (
    <SpiralTimeBoard {...track} label={`The time track. ${SEATS.map((id) => `${nameOf(id)}: space ${track.at[id]} of ${TRACK_LAST_SPACE}`).join(', ')}.`} />
  );
  const freeLeft = LEATHER_PATCH_SPACES.length - taken.length;
  const titleOf = (id: PlayerId) => (id === youId ? 'Your cloth' : isAutomaSeat(state, id) ? players[id].name : `${players[id].name}’s cloth`);
  const quilt = (id: PlayerId, main: boolean) => {
    if (isAutomaSeat(state, id)) return <AutomaPanel state={state} onInspect={on.showPatch} onRules={on.showAutoma} />;
    const mine = main && id === meId && playing;
    return (
      <QuiltBoard
        board={`${seed} ${id} ${glide.round}`} player={players[id]} label={`${titleOf(id)}: ${countEmptySpaces(players[id].grid)} empty squares`} others={id !== meId} hold={Boolean(scene) && !peeking}
        ghost={mine ? ghost : null} choosing={mine && free} onSquare={mine ? on.onSquare : undefined} onDrag={on.moveTo} onRightClick={on.rotate}
      />
    );
  };
  const tip = !ready || !tipsDue || chosen || free || away ? null
    : tips.isNew('price') ? { id: 'price', title: 'What a patch costs', text: 'The blue button is the price. The clock tells how many spaces your token moves.' }
    : tips.isNew('sewn') && me!.buttonIncome > 0 && !me!.totalIncomeEarned ? { id: 'sewn', title: 'Buttons on your cloth', text: 'Whenever your token passes a blue button on the track, every button sewn on your cloth pays 1.' }
    : tips.isNew('seven') && countEmptySpaces(me!.grid) < 56 && !state.sevenBySevenClaimedBy ? { id: 'seven', title: 'The race for 7 by 7', text: 'Whoever first fills a square of 7 by 7, without a hole, gets 7 points.' }
    : null;
  const tipBox = tip && <div className="pw-tip tc-theme" data-theme="burgundy"><CoachTip key={tip.id} tips={tips} id={tip.id} title={tip.title}>{tip.text}</CoachTip></div>;
  const market = (
    <PatchworkMarket
      state={state} seat={me ? home : acting} own={home === youId} chosen={chosen?.patch.id ?? null} phone={isPhone} hold={Boolean(scene) && !peeking} glideKey={`${seed} ${glide.round}`} calling={calling === 'market'}
      onPick={on.pick} onPull={on.pull} onHover={on.hover} onInspect={on.showPatch}
    />
  );
  const menu = (
    <GameMenu
      theme="burgundy" seed={seed} guide={PATCHWORK_GUIDE} playing={playing} onRules={() => setInspect({ kind: 'rules' })}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rules', label: isPhone ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => setInspect({ kind: 'rules' }) },
        isPhone
          ? { id: 'log', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => setLogOpen(true) }
          : { id: 'hotkeys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setHotkeysOpen(true) },
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );
  const seat = (id: PlayerId) => ({ id, name: nameOf(id), purse: story.purseOf(id), acting: playing && (beat ? beat.id === id : acting === id), seven: sevenBy === id });
  const sceneWords = scene && 'playerId' in scene ? sceneText(scene, personOf(players[scene.playerId].name, scene.playerId === youId), isAutomaSeat(state, scene.playerId)) : null;
  const paying = scene?.kind === 'income-harvest' ? players[scene.playerId].placedPatches.filter((p) => p.buttonIncome > 0) : [];
  const closeScene = () => { setPeeking(false); story.next(); };
  const shownCloth = view === 'track' ? home : view;
  const hidden = getOpponentId(shownCloth);

  const againList = lan.lobby?.again ?? [];
  const waitingOnMe = online && meId && !playing && !againList.includes(lan.clientId)
    ? SEATS.filter((id) => lan.seatOwners[id] && lan.seatOwners[id] !== lan.clientId && againList.includes(lan.seatOwners[id])).map((id) => players[id].name)
    : [];

  return (
    <TurnContext.Provider value={myTurn && !shared ? 'It is your turn.' : null}>
      {/* The mouse drags patches, and never the picture inside of one. */}
      <div ref={table} className="pw-table" onDragStart={(e) => e.preventDefault()} style={{ backgroundImage: `linear-gradient(180deg, rgba(20, 11, 6, .45), rgba(16, 9, 5, .72)), url(${PATCHWORK_ASSETS.tabletopBg})` }}>
        {isPhone ? (
          <div className="pw-phone">
            <header className="pw-bar">
              <SeatTabs
                state={state} seats={SEATS.map(seat)} shown={view === 'track' ? null : view} onShow={setViewing}
                gets={beat?.bought && beat.id !== view ? { by: beat.id, ...beat.bought } : null}
              />
              {menu}
            </header>
            <TrackStrip {...track} onOpen={() => setViewing('track')} />
            <main ref={cloth} className={`pw-view ${setupAnim.waveClass('cloth')}`} data-calling={calling === 'cloth' || undefined}>
              <div key={view} className="pw-shown">{view === 'track' ? bigTrack : quilt(view, true)}</div>
            </main>
            {tipBox}
            {notes}
            {line}
            <div className={`pw-market-box ${setupAnim.waveClass('market')}`}>{market}</div>
            {actions}
          </div>
        ) : (
          <div className="pw-desk">
            <header className="pw-bar">
              <strong>Patchwork</strong>
              <button type="button" className="pw-btn" onClick={() => setLogOpen(true)}><ScrollText size={17} /> What happened</button>
              {menu}
            </header>
            <div className="pw-top">{notes}{line}</div>
            <section ref={cloth} className={`pw-panel pw-main ${setupAnim.waveClass('cloth')}`} data-calling={calling === 'cloth' || undefined}>
              <SeatHead state={state} {...seat(shownCloth)} title={titleOf(shownCloth)} />
              <div className="pw-view"><div key={shownCloth} className="pw-shown">{quilt(shownCloth, true)}</div>{tipBox}</div>
              {actions}
            </section>
            <section className={`pw-time ${setupAnim.waveClass('track')}`}><div className="pw-view">{bigTrack}</div></section>
            <section className={`pw-panel pw-market-box ${setupAnim.waveClass('market')}`}>{market}</section>
            <aside className={`pw-panel pw-side ${setupAnim.waveClass('cloth')}`}>
              <SeatHead state={state} {...seat(hidden)} title={hidden === youId ? 'Your cloth' : players[hidden].name}>
                {!isAutomaSeat(state, hidden) && <button type="button" className="pw-btn" onClick={() => setViewing(hidden === home ? null : hidden)} aria-label={`Show larger: ${titleOf(hidden)}`} title="Show it larger"><Maximize2 size={18} /></button>}
              </SeatHead>
              <div className="pw-view"><div key={hidden} className="pw-shown">{quilt(hidden, false)}</div></div>
              <ul className="pw-race">
                <li>
                  <img src={PATCHWORK_ASSETS.tokens.bonus7x7} alt="" />
                  <span><b>7 by 7</b> {sevenBy ? `${nameOf(sevenBy)} got the 7 points for it.` : state.automa ? `7 points, unless ${players.p2.name} gets to the red rosette on the track first.` : 'The first full square of 7 by 7 is worth 7 points.'}</span>
                </li>
                <li>
                  <img src={PATCHWORK_ASSETS.tokens.leatherPatch} alt="" />
                  <span><b>{freeLeft ? `${freeLeft} free ${freeLeft === 1 ? 'patch' : 'patches'} left` : 'No free patches left'}</b> {freeLeft ? 'The first token to pass a brown square gets one.' : 'All five are taken.'}</span>
                </li>
              </ul>
            </aside>
          </div>
        )}

        <SetupStageToast setup={setupAnim} />
        <Moment
          id={atEnd ? 'end' : begun ? 'start' : 'setup'} theme="burgundy" hold={setupAnim.isAnimating || covered || Boolean(beat) || !playing || !(fresh || atEnd)}
          title={atEnd ? `${nameOf(atEnd)} ${atEnd === youId ? 'are' : 'is'} at the end!` : `${nameOf(acting)} ${acting === youId ? 'start' : 'starts'}!`}
          text={atEnd ? `${nameOf(getOpponentId(atEnd))} ${getOpponentId(atEnd) === youId ? 'play' : 'plays'} on until the last space.` : 'Fill your cloth. Every empty square costs 2 points at the end.'}
        />

        {logOpen && (
          <div className="pw-drawer-backdrop" onClick={() => setLogOpen(false)}>
            <div className="pw-drawer" role="dialog" aria-modal="true" aria-label="What happened" onClick={(e) => e.stopPropagation()}>
              <div className="pw-modal-head">
                <h2>What happened</h2>
                <button type="button" className="pw-close" onClick={() => setLogOpen(false)} aria-label="Close: What happened"><X size={20} /></button>
              </div>
              <TurnCall onBack={() => setLogOpen(false)} />
              <ol className="pw-log">
                {[...log].reverse().map((entry) => (
                  <li key={entry.id} data-tone={entry.tone}>
                    {entry.actorId && <img src={tokenOf(entry.actorId)} alt="" />}
                    {logText(entry, youId)}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
        {inspect && <PatchworkHelpCard target={inspect} automa={Boolean(state.automa)} onClose={() => setInspect(null)} />}
        {hotkeysOpen && <HotkeysGuideModal title="Keys" shortcuts={HOTKEYS} onClose={() => setHotkeysOpen(false)} />}

        {!playing && !beat && (
          <div ref={countRef} className="pw-count" onClick={() => { if (!counted) setCountSeen(true); }}>
            <FinalCount
              match={seed} players={SEATS.map((id) => ({ id, name: players[id].name, color: players[id].color, image: tokenOf(id) }))} rows={finalRows(state)}
              winners={state.winnerId ? [state.winnerId] : []} reason={tieText(state, youId)} meId={youId} theme="burgundy"
              next={(
                <>
                  {waitingOnMe.length > 0 && (
                    <p className="pw-rematch-note" role="status">
                      {waitingOnMe.join(' and ')} {waitingOnMe.length === 1 ? 'wants' : 'want'} to play again.
                    </p>
                  )}
                  <NextGame lan={lan} seats={SEATS.map((id) => players[id])} onLocal={onNewGame} theme="burgundy" />
                </>
              )}
            />
          </div>
        )}
        {scene && sceneWords && (
          <CombatCutsceneModal
            className="pw-pop" kicker={sceneWords.kicker} title={sceneWords.title} subtitle={sceneWords.text} accentColor="#d9a441"
            peekBoard={peeking} onTogglePeek={() => setPeeking((v) => !v)} onClose={closeScene} onDisableCutscenes={() => setCutscenesEnabled(false)}
          >
            <div className="pw-scene" data-many={paying.length > 9 ? 'very' : paying.length > 5 || undefined}>
              {scene.kind === 'income-harvest'
                ? paying.length > 0
                  ? paying.map(({ instanceId, cells, color, accent, pattern, buttonIncome }) => (
                    <span key={instanceId} style={{ '--cols': new Set(cells.map(([, col]) => col)).size } as React.CSSProperties}>
                      <PatchTileArt cells={cells} color={color} accent={accent} pattern={pattern} buttonIncome={buttonIncome} />
                    </span>
                  ))
                  : isAutomaSeat(state, scene.playerId) && state.automa?.currentCard
                    ? <img className="pw-scene-card" src={automaCardFace(state.automa.currentCard)} alt={`Automa card: ${count(scene.incomeEarned, 'button')}`} />
                    : <img src={PATCHWORK_ASSETS.tokens.button5} alt={count(scene.incomeEarned, 'button')} />
                : <img src={PATCHWORK_ASSETS.tokens.bonus7x7} alt="" />}
            </div>
          </CombatCutsceneModal>
        )}
      </div>
    </TurnContext.Provider>
  );
};
