import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Keyboard, Landmark, ScrollText, Sparkles, UserPlus } from 'lucide-react';
import { HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import { useAwaySeats } from '../../hub/useAwaySeats';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useMediaQuery } from '../../hub/useViewport';
import { actionsFor } from './actions';
import { runHegemonyAiStep } from './ai';
import { TurnButtons } from './components/HegBoard';
import { ROLE_PICTURE, type Board, type Sheet } from './components/HegParts';
import { goOnLabel, isPage, PeekBar, RoundPage, Scene, votePatienceMs, VoteSheet, type Ballot } from './components/HegScenes';
import { Sheets } from './components/HegSheets';
import { ROLE_META } from './data';
import { canTakeFreeAction, continueFromProduction, continueFromScoring, endTurn, getActiveRole, setStandIn, submitElectionVote } from './engine';
import { HEGEMONY_GUIDE } from './guide';
import { HegemonyDesk } from './HegemonyDesk';
import { HegemonyPhone } from './HegemonyPhone';
import { finalRows, isComputer, newsFor, nowText, roundMoment, stillToVote, tieReason } from './tell';
import type { HegemonyCutsceneEvent, HegemonyState, RoleId } from './types';
import { CLASS_NAME } from './words';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '7'], label: 'Read or use one of your cards' },
  { keys: ['A'], label: 'Give a card away for a basic action' },
  { keys: ['F'], label: 'Free actions' },
  { keys: ['E'], label: 'End your turn' },
  { keys: ['H'], label: 'Put your cards away, or show them' },
  { keys: ['S'], label: 'All classes and their points' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['P'], label: 'Look at the board while a page is open' },
  { keys: ['C'], label: 'Scenes on or off' },
  { keys: ['Esc'], label: 'Close' },
  { keys: ['?'], label: 'This list' },
];

/** Each line stays long enough to be read. */
const SETUP_LINE_MS = 1200;
const SETUP_WAVES = [
  { id: 'board', label: 'One country for all classes', delayMs: 0 },
  { id: 'laws', label: 'Seven laws are in force', delayMs: SETUP_LINE_MS },
  { id: 'jobs', label: 'The companies open, and people have work', delayMs: 2 * SETUP_LINE_MS },
  { id: 'hand', label: 'Everybody gets seven cards', delayMs: 3 * SETUP_LINE_MS },
];

/** For each step of a computer: long enough to see it, and to read what it did. */
const COMPUTER_STEP_MS = 1800;
/** Online they wait for whoever reads a scene on this device, but not for good. */
const PATIENCE_MS = 12_000;

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

const turnOf = (s: HegemonyState): string =>
  [s.round, s.phase, s.actionTurn, s.activeRoleIndex, Boolean(s.mainDone), s.activeElection ? `${s.activeElection.policyId}${s.activeElection.targetSection}` : ''].join(' ');

const computerMoves = (s: HegemonyState): boolean => s.phase === 'action' && !s.activeElection && s.players[getActiveRole(s)].isAi;

const BASIC_EXAMPLE: Record<RoleId, string> = {
  working: 'sending workers to work', middle: 'sending workers to work', capitalist: 'building a company', state: 'solving an event',
};

/** What only reads may stay open when a turn ends. The rest is a move of that turn. */
const MOVES: ReadonlyArray<Sheet['k']> = ['list', 'choose', 'assign', 'buy'];

interface HegemonyTableProps {
  state: HegemonyState;
  lan: ReturnType<typeof useLanRoom<HegemonyState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const HegemonyTable: React.FC<HegemonyTableProps> = ({ state, lan, onNewGame, onBackHome, onSit }) => {
  const phone = useIsPhone();
  const upright = useMediaQuery('(max-width: 1020px) and (orientation: portrait)');
  const compact = phone || upright;
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('hegemony');
  const tips = useFirstTimeTips('hegemony');
  const { seed, phase, round, players } = state;
  const active = getActiveRole(state);
  const el = state.activeElection;
  const over = phase === 'game_over';
  const between = phase === 'production' || phase === 'scoring';

  const online = Boolean(lan.roomId);
  const people = state.turnOrder.filter((r) => !isComputer(state, r));
  const shared = !online && people.length > 1;

  /** Nobody has moved yet: the table is laid out in front of everybody. */
  const untouched = round === 1 && phase === 'action' && state.log.length === 1;
  const setup = useSetupChoreography({ matchKey: String(seed), waves: SETUP_WAVES, enabled: untouched, settleDurationMs: SETUP_LINE_MS });

  // ---- Scenes, one after the other. A page that has just been opened starts with the next one. ----
  const scenes = state.cutscenes ?? [];
  const page = scenes.filter(isPage).pop();
  const [seen, setSeen] = useMatchMemory('hegemony.seen', seed, between && page ? page.seq - 1 : scenes[scenes.length - 1]?.seq ?? 0);
  const scene = scenes.find((s) => s.seq > seen && (isPage(s) || cutscenesEnabled)) ?? null;
  // The table stays as it was until every vote has been counted on this screen.
  const [told, setTold] = useState(0);
  const before = useRef(state);
  const untold = cutscenesEnabled && scenes.some((s) => s.vote && s.seq > Math.max(seen, told));
  if (!untold) before.current = state;
  const view = untold ? before.current : state;

  // ---- Who is at this device ----
  const held = useRef<RoleId | null>(null);
  const undecided = el ? stillToVote(state, el).filter((r) => people.includes(r)) : [];
  // Whoever has the device votes first
  const toAct = el ? undecided.find((r) => r === held.current) ?? undecided[0] ?? null : phase === 'action' && !players[active].isAi ? active : null;
  // The table is laid out from the second picture on. Before that, nobody has to be asked who they are.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const { holder, cover } = useHandOver(ready && toAct && !scene && !setup.isAnimating ? { id: toAct, name: players[toAct].name } : null, shared, undefined, seed);
  const me = (online ? lan.controlledPlayerId : shared ? holder : people[0] ?? null) as RoleId | null;
  held.current = me;
  /** "You" is only clear on a device of one's own. */
  const you = shared ? null : me;
  const eyes = { me, shared };
  const mine = !scene && !setup.isAnimating && phase === 'action' && !el && active === me && !players[me].isAi;
  const voting = !scene && el && me && !players[me].isAi && !el.confirmedRoles.includes(me) && (!shared || me === toAct) ? el : null;
  useTableTurn({ mine: me !== null && !players[me].isAi && (el ? !el.confirmedRoles.includes(me) : phase === 'action' && active === me), online, name: 'Hegemony' });

  // ---- What is open on this screen ----
  const turn = turnOf(state);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [giving, setGiving] = useState<string | null>(null);
  const [review, setReview] = useState<HegemonyCutsceneEvent | null>(null);
  const [keysOpen, setKeysOpen] = useState(false);
  const [handUp, setHandUp] = useChoice(String(mine), mine);
  const [ballot, setBallot] = useChoice<Ballot>(`${turn} ${me}`, { stance: el?.proposer === me ? 'favor' : null, paid: 0 });
  useEffect(() => {
    setGiving(null);
    setSheet((open) => (open && MOVES.includes(open.k) ? null : open));
  }, [turn, me]);
  const onTop = scene ? `scene ${scene.seq}` : voting ? `vote ${turn}` : '';
  const [peekAt, setPeekAt] = useState('');
  const peeking = onTop !== '' && peekAt === onTop;
  const togglePeek = () => setPeekAt(peeking ? '' : onTop);
  const covered = (onTop !== '' && !peeking) || Boolean(sheet || review || keysOpen || cover);

  // ---- Moves ----
  const { mutateShared, runsComputers } = lan;
  const act = (move: (now: HegemonyState) => HegemonyState) => {
    setSheet(null);
    mutateShared(
      // The turn may be over by the time this arrives: then it must not move for somebody else.
      (now) => (now.phase === 'action' && !now.activeElection && getActiveRole(now) === me && !now.players[me].isAi ? move(now) : now),
      (then, now) => turnOf(then) === turnOf(now),
    );
  };
  const vote = () => {
    const { stance, paid } = ballot;
    if (!me || !stance) return;
    mutateShared((now) => (turnOf(now) === turn ? submitElectionVote(now, me, stance, paid) : now), (then, now) => turnOf(then) === turnOf(now));
  };
  /** Anybody at the table may start the next step after a page. The others still read theirs. */
  const goOn = () => mutateShared(
    (now) => (now.round !== round || now.phase !== phase ? now : phase === 'production' ? continueFromProduction(now) : continueFromScoring(now)),
    () => true,
  );
  const mayGoOn = between && (me !== null || !online);
  const closeScene = () => {
    if (!scene) return;
    setSeen(scene.seq);
    if (mayGoOn && scene.kind === phase && scene.round === round) goOn();
  };
  const board: Board = {
    state: view, me, mine, hold: covered, open: setSheet,
    defs: useMemo(() => (mine ? actionsFor(state, me!).filter((d) => d.free || !state.mainDone) : []), [mine, state, me]),
  };

  // ---- Computers. One device moves them: the host's, or another one while the host is gone. ----
  const [patience, setPatience] = useState(0);
  useEffect(() => {
    if (!online || !scene) return;
    const waitMs = scene.vote ? votePatienceMs(scene, state) : PATIENCE_MS;
    const timer = window.setTimeout(() => setPatience(scene.seq), waitMs);
    return () => window.clearTimeout(timer);
  }, [online, scene?.seq]);
  const busy = online ? scene !== null && !peeking && patience !== scene.seq : covered;
  const theirs = computerMoves(state) && runsComputers && !setup.isAnimating && !busy;
  useEffect(() => {
    if (!theirs) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (computerMoves(now) ? runHegemonyAiStep(now) : now), undefined, true);
    }, COMPUTER_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [state, theirs, mutateShared]);

  const away = useAwaySeats(lan.here, lan.seatOwners);
  const waitingFor = el ? stillToVote(state, el).find((r) => away.has(r)) ?? null : phase === 'action' ? active : null;

  // ---- The big moments ----
  const [begun, setBegun] = useMatchMemory('hegemony.begun', seed, !untouched);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  const moment = round > 1 ? roundMoment(state, you)
    : you ? { title: `You lead ${CLASS_NAME[you]}`, text: ROLE_META[you].about }
    : { title: 'The game begins!', text: 'Five rounds, and the most points win.' };
  /** The winner has been named here, so the rest of the table may say it as well. */
  const [counted, setCounted] = useMatchMemory('hegemony.counted', seed, false);
  const finalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!over || scene || counted) return;
    const root = finalRef.current;
    if (!root) return;
    const check = () => {
      if (root.querySelector('[data-over], .fc-back')) setCounted(true);
    };
    check();
    const obs = new MutationObserver(check);
    obs.observe(root, { attributes: true, attributeFilter: ['data-over'], childList: true, subtree: true });
    return () => obs.disconnect();
  }, [over, scene, counted]);
  /** Laws, goods and money come with the final count, and not before it. */
  const points = (r: RoleId): number => (over && !counted && state.finalBreakdown ? state.finalBreakdown[r].baseVp : view.players[r].vp);

  // ---- Keyboard ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Scenes and the dialogs of the hub have their own keys.
      if (keysOpen || cover || (scene && !isPage(scene)) || document.querySelector('dialog[open]') || (over && !counted)) return;
      const key = e.key.toLowerCase();
      if (key === 'p' && onTop) return togglePeek();
      if (onTop && !peeking) return;
      const toggle = (next: Sheet) => setSheet(sheet?.k === next.k ? null : next);
      if (key === 'escape') { setSheet(null); return setReview(null); }
      if (key === '?') return setKeysOpen(true);
      if (key === 'l') return toggle({ k: 'log' });
      if (key === 'g') return toggle({ k: 'rules' });
      if (key === 's') return toggle({ k: 'standings' });
      if (key === 'c') return toggleCutscenes();
      if (!me) return;
      if (key === 'h') return setHandUp(!handUp);
      const card = players[me].hand[Number(key) - 1];
      if (card) return setSheet({ k: 'card', id: card.id });
      if (!mine || sheet) return;
      if (key === 'a' && !state.mainDone) setSheet({ k: 'list', free: false });
      if (key === 'f') setSheet({ k: 'list', free: true });
      if (key === 'e' && state.mainDone) act((now) => endTurn(now, me));
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // ---- The parts of the table ----
  const menu = (
    <GameMenu
      seed={seed} guide={HEGEMONY_GUIDE} playing={!over} onRules={() => setSheet({ k: 'rules' })}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        ...(onSit && !over ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'log', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => setSheet({ k: 'log' }) },
        ...(['production', 'scoring'] as const).flatMap((kind) => scenes.filter((s) => s.kind === kind && s.seq <= seen).slice(-1)).map((s) => ({
          id: s.kind, label: `${s.kind === 'production' ? 'Money' : 'Points'} of round ${s.round}`, icon: <Landmark size={15} />, onClick: () => setReview(s),
        })),
        { id: 'rules', label: 'All the rules', icon: <BookOpen size={15} />, onClick: () => setSheet({ k: 'rules' }) },
        ...(compact ? [] : [{ id: 'keys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setKeysOpen(true) }]),
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );
  const watcher = me === null && !shared;
  const standIn = (id: string, on: boolean) => mutateShared((now) => setStandIn(now, id as RoleId, on), () => true, true);
  const line = (
    <div className="heg-line">
      <TurnLine mine={mine || Boolean(voting)} last={lan.error ?? (setup.isAnimating || over ? null : watcher ? newsFor(view, eyes)[0] ?? null : newsFor(view, eyes))}>
        {setup.isAnimating ? 'The table is being laid out.' : nowText(view, { ...eyes, counted: !over || counted })}
      </TurnLine>
      <AwayNote
        lan={lan} seats={state.turnOrder.map((r) => players[r])} waitingFor={waitingFor}
        onStandIn={standIn}
      />
    </div>
  );
  const buttons = (mine || (mayGoOn && !scene)) && (
    <TurnButtons
      board={board} goOn={mayGoOn ? { label: goOnLabel({ kind: phase, round }, state), onClick: goOn } : null}
      onGiveAway={() => { setGiving(null); setSheet({ k: 'list', free: false }); }} onEnd={() => act((now) => endTurn(now, me!))}
    />
  );
  const tip = mine && (
    <div className="tc-theme">
      {!state.mainDone ? (
        <CoachTip tips={tips} id="card" title="Your cards">
          Tap a card to read it. Then use it, or give it away for a basic action, such as {BASIC_EXAMPLE[me!]}.
        </CoachTip>
      ) : canTakeFreeAction(state, me!) && (
        <CoachTip tips={tips} id="free" title="A free action">
          You have one each turn, and it costs no card. If none helps you now, end your turn.
        </CoachTip>
      )}
    </div>
  );
  const parts = { board, you, points, menu, line, buttons, tip, setup };

  return (
    <>
      {compact ? <HegemonyPhone {...parts} /> : <HegemonyDesk {...parts} handUp={handUp} onHand={() => setHandUp(!handUp)} />}

      <SetupStageToast setup={setup} />
      <Moment id={round > 1 ? round : begun ? 'start' : 'setup'} hold={setup.isAnimating || covered} {...moment} />

      <Sheets board={board} sheet={sheet} giving={giving} onGive={setGiving} act={act} onClose={() => setSheet(null)} points={points} />
      {review && <RoundPage scene={review} state={state} me={you} tips={tips} label="Close" onClose={() => setReview(null)} />}
      {voting && !peeking && (
        <VoteSheet
          state={state} me={me!} tips={tips} ballot={ballot} away={online ? away : undefined}
          onStandIn={online ? standIn : undefined} onBallot={setBallot} onVote={vote} onPeek={togglePeek}
        />
      )}
      {scene && isPage(scene) && !peeking && <RoundPage scene={scene} state={state} me={you} tips={tips} label={mayGoOn ? goOnLabel(scene, state) : 'Close'} onClose={closeScene} onPeek={togglePeek} />}
      {peeking && voting && <PeekBar label="The vote is waiting for you" back="Return to Choice" onBack={togglePeek} />}
      {peeking && scene && isPage(scene) && <PeekBar label="A look at the board" back="Return to the page" onBack={togglePeek} />}
      {scene && !isPage(scene) && (
        <Scene
          key={scene.seq} scene={scene} state={state} me={you} peeking={peeking} onPeek={togglePeek} onTold={() => setTold(scene.seq)}
          onClose={closeScene} onOff={() => { setCutscenesEnabled(false); closeScene(); }}
        />
      )}
      {keysOpen && <HotkeysGuideModal title="Keys" shortcuts={HOTKEYS} onClose={() => setKeysOpen(false)} />}

      {over && !scene && (
        <div ref={finalRef} className="heg-final">
          <FinalCount
            match={seed} rows={finalRows(state)} winners={[state.winnerRole ?? state.turnOrder[0]]} reason={tieReason(state)} meId={you}
            players={state.turnOrder.map((r) => ({ id: r, name: players[r].name, color: ROLE_META[r].color, image: ROLE_PICTURE[r] }))}
            next={<NextGame lan={lan} seats={state.turnOrder.map((r) => players[r])} onLocal={onNewGame} />}
          />
        </div>
      )}
      {cover}
    </>
  );
};
