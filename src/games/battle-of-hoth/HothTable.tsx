import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Flag, Hourglass, Keyboard, ScrollText, Shield, Swords, Trophy, UserPlus } from 'lucide-react';
import { HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { useMatchMemory } from '../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import { useTvHotkeys, type TvRole } from '../../hub/tvRoom';
import { useAwaySeats } from '../../hub/useAwaySeats';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography, type SetupChoreographyResult, type SetupWave } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone } from '../../hub/useViewport';
import { diceClock } from './dice';
import { hothGuide } from './guide';
import { askAgainForPictures, loadFightPictures, HOTH_TABLE_IMG } from './hothAssets';
import { computerActs, hexKey, seatToAct, setStandIn, takeAiStep, unitById, type HothState, type RollRecord, type Side, type StepResult } from './hothEngine';
import { HothDesk } from './HothDesk';
import { HothDialog } from './HothDialog';
import { HothHelp, type HelpTopic } from './HothHelp';
import type { HothTableView, Sheet } from './HothPanel';
import { HothPhone } from './HothPhone';
import { HothResult, NewsScene, RollAgain, RollScene, useDiceTime } from './HothScenes';
import { CardSheet, CardsSheet, LogSheet, OverviewSheet, SupportSheet } from './HothSheets';
import { HothTvTable } from './HothTvTable';
import { almostThere, count, newsSince, newsStory, outcome, rollStory, sideName, tableNow, winsByGoal, type Reader } from './story';
import { useChoice, usePlay } from './usePlay';
import { beatMs, useShow } from './useShow';

const SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'The snowfield is laid out', delayMs: 0 },
  { id: 'units', label: 'Both armies take their places', delayMs: 320 },
  { id: 'hud', label: 'The medals lie ready', delayMs: 920 },
  { id: 'hand', label: 'Both players draw their cards', delayMs: 1520 },
];

/** The shared dealing begins after the first picture. Until then the table is empty, and not full for a blink. */
function useDealing(seed: number, fresh: boolean): SetupChoreographyResult {
  const setup = useSetupChoreography({ matchKey: String(seed), waves: SETUP_WAVES, enabled: fresh, settleDurationMs: 560 });
  const [begun, setBegun] = useState<number | null>(null);
  useEffect(() => setBegun(seed), [seed]);
  if (!fresh || begun === seed) return setup;
  return { ...setup, isAnimating: true, waveClass: () => 'hub-setup-hidden', currentLabel: SETUP_WAVES[0]!.label, stepNumber: 1, progress: 0 };
}

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Read a card, or choose a part of the map' },
  { keys: ['Tab', 'Enter'], label: 'Go from hex to hex, and choose one' },
  { keys: ['Enter'], label: 'The yellow button' },
  { keys: ['Esc'], label: 'Close, or choose again' },
  { keys: ['U'], label: 'Take the last step back' },
  { keys: ['S'], label: 'Support cards' },
  { keys: ['P'], label: 'Look at the map while a pop-up is open' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['C'], label: 'Cutscenes on or off' },
  { keys: ['?'], label: 'This list' },
];

const TV_HOTKEYS: HotkeySpec[] = [
  { keys: ['Q'], label: 'Show the join code' },
  { keys: ['F'], label: 'Full screen' },
  { keys: ['C'], label: 'Cutscenes on or off' },
  { keys: ['P'], label: 'Look at the map while a pop-up is open' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['?'], label: 'This list' },
];

/** The eye has followed the last step by now. The next one of a computer player comes this much later. */
const COMPUTER_AFTER_MS = 650;
/** The battle does not stand still because somebody reads a pop-up on the device that moves the computer. */
const COMPUTER_ANYWAY_MS = 15000;

/** Dice that may be rolled again, where no scene shows them. */
const RollAgainDialog: React.FC<{ title: string; roll: RollRecord; dice: HothTableView['play']['dice']; rolls: boolean; onClose: () => void }> = ({ title, roll, dice, rolls, onClose }) => {
  const clock = useMemo(() => (rolls ? diceClock(roll) : undefined), [roll, rolls]);
  const time = useDiceTime(clock, String(roll.rollId));
  return (
    <HothDialog title={title} maxWidth={520} onClose={onClose}>
      <RollAgain roll={roll} dice={dice} clock={clock} time={time} size={50} />
    </HothDialog>
  );
};

/** Where the shot goes, as long as it is not over. */
function shotOnMap(state: HothState, told: RollRecord | null | undefined): HothTableView['board']['shot'] {
  const roll = told ?? (state.phase === 'retreat' ? state.lastRoll : null);
  const to = roll && (unitById(state, roll.targetId) ?? state.structures.find((s) => s.id === roll.targetId));
  if (!to) return null;
  const from = unitById(state, roll.attackerId);
  return { from: from ? { col: from.col, row: from.row } : null, to: { col: to.col, row: to.row }, side: roll.side ?? state.players[state.active].side };
}

interface HothTableProps {
  state: HothState;
  lan: ReturnType<typeof useLanRoom<HothState>>;
  role: TvRole;
  /** Two people share this device, and do not want to show each other their cards. */
  handOver: boolean;
  /** Without a room: the same mission once more. */
  onAgain: () => void;
  onNewGame: () => void;
  /** Somebody who watches wants to play after all. */
  onTakeSeat?: () => void;
  onBackHome: () => void;
}

/** A running battle, on whatever device it is shown. */
export const HothTable: React.FC<HothTableProps> = ({ state, lan, role, handOver, onAgain, onNewGame, onTakeSeat, onBackHome }) => {
  const isPhone = useIsPhone();
  const { isTv, isHandheld, sharedBoard } = role;
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('battle-of-hoth');
  const { players, seed = 0 } = state;
  const online = Boolean(lan.roomId);
  const over = state.winner !== null;
  const guide = useMemo(() => hothGuide(state.setup.scenarioId), [state.setup.scenarioId]);

  useEffect(loadFightPictures, []);
  useEffect(askAgainForPictures, [lan.connected]);

  // ---- Who is at this device ----
  const seatOf = (id: string | null): 0 | 1 | null => (id === players[0].id ? 0 : id === players[1].id ? 1 : null);
  const people = ([0, 1] as const).filter((i) => !players[i].isAi || players[i].standIn);
  const shared = !online && people.length === 2;
  const secret = shared && handOver;
  const ownSeat = isTv ? null : online ? seatOf(lan.controlledPlayerId) : people[0] ?? 0;

  // ---- What this screen has told already ----
  /** The TV plays the scenes. Is it gone, then the phones do. */
  const silent = isHandheld && !lan.hostGone;
  const { view, beat, after, settled, trail, close } = useShow(state, {
    scenes: silent || cutscenesEnabled,
    mine: (now) => !isTv && !now.players[seatToAct(now)].isAi && (shared || seatToAct(now) === ownSeat),
  });
  /** Nobody has done anything yet: the table is laid out in front of everybody. */
  const fresh = state.turn === 1 && state.phase === 'play' && !state.news && !over;
  const setup = useDealing(seed, fresh);
  /** Whoever falls back on a shared device only taps a hex: nobody has to pass it on for that. */
  const keeperOf = (now: HothState) => (now.phase === 'retreat' ? now.active : seatToAct(now));
  const keeper = keeperOf(state);
  const { holder, cover } = useHandOver(secret && settled && !over && !setup.isAnimating ? { id: players[keeper].id, name: players[keeper].name } : null, secret, 'ice', String(seed));
  const seat = !shared ? ownSeat : secret ? seatOf(holder) : keeperOf(view);
  /** "You" is only clear on a device of one's own. */
  const reader: Reader = shared ? null : seat;
  const viewOver = view.winner !== null;
  const acting = seatToAct(view);

  const myTurn = seat !== null && !viewOver && settled && !view.players[acting].isAi && (shared ? keeperOf(view) === seat : acting === seat);
  const canAct = myTurn && !setup.isAnimating;
  useTableTurn({ mine: myTurn, online, name: 'Battle of Hoth' });

  // ---- Moves ----
  const { mutateShared, runsComputers } = lan;
  const act = (move: (now: HothState) => StepResult) => mutateShared(
    (now) => {
      // Somebody else may have to decide by the time this arrives.
      if (seatToAct(now) !== acting || now.players[acting].isAi) return now;
      const moved = move(now);
      return moved.ok ? moved.state : now;
    },
    (then, now) => now.turn === then.turn && now.phase === then.phase && seatToAct(now) === seatToAct(then),
  );
  const play = usePlay(view, seat, canAct, act);

  const [help, setHelp] = useState<HelpTopic | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [card, setCard] = useState<{ uid: string; side: Side } | null>(null);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [infoKey, setInfoKey] = useChoice<string | null>([view.turn, view.phase].join(), null);
  const [looking, setLooking] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [diceAside, setDiceAside] = useChoice(String(view.lastRoll?.rollId), false);
  const [dismissedRollId, setDismissedRollId] = useState<number | null>(null);

  // ---- Scenes ----
  /** Dice that lie on the table until their player has decided. */
  const openRoll = view.phase === 'reroll' && view.lastRoll?.open ? view.lastRoll : null;
  const roll = beat?.kind === 'roll' ? beat.roll : openRoll && openRoll.rollId !== dismissedRollId ? openRoll : null;
  const sceneRoll = silent || !cutscenesEnabled ? null : roll;
  const showScene = Boolean(sceneRoll || (beat && !silent));
  const sceneKey = sceneRoll ? `roll ${sceneRoll.rollId ?? 0}` : showScene && beat?.kind === 'news' ? `news ${beat.news.id}` : '';
  const [peeking, setPeeking] = useChoice(sceneKey, false);
  const covered = Boolean((showScene && !peeking) || cover || help || sheet || card || hotkeysOpen || play.question);
  const closeScene = () => {
    setPeeking(false);
    if (!beat && openRoll) setDismissedRollId(openRoll.rollId ?? null);
    else close();
  };
  const scene = { reader, peeking, onPeek: () => setPeeking(!peeking), onDisable: () => setCutscenesEnabled(false), onClose: closeScene };
  useEffect(() => {
    if (!beat || !silent) return;
    const timer = window.setTimeout(close, beatMs(beat, after, reader));
    return () => window.clearTimeout(timer);
  }, [beat, silent, after, reader, close]);

  // ---- The computer player. One device moves it: the host’s, or another one while the host is gone. ----
  const aiRollHolding = Boolean(showScene && !peeking && openRoll && !beat && view.players[acting].isAi);
  const computerMoves = computerActs(state) && runsComputers && !setup.isAnimating && (online || (settled && !covered));
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (computerActs(now) ? takeAiStep(now) : now), undefined, true);
    }, settled && !aiRollHolding ? COMPUTER_AFTER_MS : COMPUTER_ANYWAY_MS);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, settled, aiRollHolding, mutateShared]);

  // ---- Keyboard ----
  useTvHotkeys(isTv, () => setShowJoin(true), { c: toggleCutscenes, g: () => setHelp({ tab: 'rules' }), '?': () => setHotkeysOpen(true) });
  useEffect(() => {
    if (isTv) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and dialogs have their own keys.
      if ((showScene && !peeking) || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const key = e.key.toLowerCase();
      if (setup.isAnimating && (key === 'escape' || key === ' ')) {
        e.preventDefault();
        return setup.skip();
      }
      if (key === 'escape') return infoKey ? setInfoKey(null) : play.back?.undo ? undefined : play.back?.run();
      if (key === 'u') return play.back?.run();
      if (key === '?') return setHotkeysOpen(true);
      if (key === 'g') return setHelp({ tab: 'rules' });
      if (key === 'l') return setSheet('log');
      if (key === 's' && play.support.length > 0) return setSheet('support');
      if (key === 'c') return toggleCutscenes();
      if (key === 'enter' && play.main && !play.main.disabled && !(e.target instanceof Element && e.target.closest('button, [role="button"], a, summary'))) {
        e.preventDefault();
        return play.main.run();
      }
      const n = Number(key) - 1;
      if (!(n >= 0) || seat === null) return;
      if (play.parts) return void (play.parts[n]?.units && play.parts[n]!.run());
      const uid = play.cards.from === 'hand' ? view.players[seat].hand[n] : play.cards.from === 'recon' ? view.reconChoices[n] : undefined;
      if (uid) play.cards.pick(uid);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---- The big moments ----
  const [begun, setBegun] = useMatchMemory('bgh.battle-of-hoth.begun', String(seed), !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun, setBegun]);
  const [endedHere] = useState(!over);
  const almost = settled && !over ? almostThere(state) : [];
  const nameOf = (i: 0 | 1) => (i === reader ? 'You' : players[i].name);
  const goalOf = (i: 0 | 1) => (winsByGoal(players[i]) ? `The ${sideName(players[i].side)} wins by the mission goal.` : `The ${sideName(players[i].side)} needs ${count(players[i].medalGoal, 'medal')}.`);

  // ---- Words ----
  const told = beat && (beat.kind === 'news' ? newsStory(after, beat.news, reader).line : rollStory(after, beat.roll, reader).title);
  const now = tableNow(view);
  const passing = secret && settled && !viewOver && keeper !== seat;
  const watching = online && seat === null && !isTv;
  const say = setup.isAnimating ? 'One moment. The table is laid out.'
    : told ? (silent ? `Look at the TV: ${told}.`.replace(/([.!?])\.$/, '$1') : told)
    : viewOver ? outcome(view, reader)!.title
    : passing ? `${players[keeper].name} is next.`
    : seat !== null && !shared && players[seat].standIn ? 'The computer plays for you.'
    : myTurn ? (shared ? `${view.players[acting].name}: ${play.prompt}` : play.prompt)
    : acting === reader ? (view.phase === 'play' ? 'Your turn.' : 'Now you decide.')
    : `${watching ? 'You are watching. ' : ''}${now.title}. ${now.text}`;
  const wrong = lan.error ?? play.problem;
  const line = (
    <TurnLine theme="ice" className={`hoth-line${wrong ? ' is-wrong' : ''}`} mine={myTurn} last={wrong ?? (told || fresh ? null : viewOver ? outcome(view, reader)!.reason : newsSince(view, reader))}>{say}</TurnLine>
  );

  const result = over && looking && <button type="button" className="hoth-btn is-main" onClick={() => setLooking(false)}><Trophy size={18} aria-hidden="true" /> Result</button>;
  const menu = (
    <GameMenu
      theme="ice" seed={seed} guide={guide} onRules={() => setHelp({ tab: 'rules' })} playing={!over || !settled}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount, url: role.inviteUrl } : null}
      infoItems={[{ id: 'mission', icon: <Flag size={14} />, label: `${state.scenarioName}, turn ${view.turn}` }]}
      actions={[
        ...(onTakeSeat ? [{ id: 'seat', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onTakeSeat }] : []),
        ...(isTv ? [] : [{ id: 'log', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => setSheet('log') }]),
        { id: 'armies', label: 'Mission and both armies', icon: <Shield size={15} />, onClick: () => setSheet('overview') },
        { id: 'rules', label: 'All the rules', icon: <BookOpen size={15} />, onClick: () => setHelp({ tab: 'rules' }) },
        ...(silent ? [] : [{ id: 'cutscenes', label: 'Cutscenes', icon: <Swords size={15} />, badge: cutscenesEnabled ? 'ON' : 'OFF', keepOpen: true, onClick: toggleCutscenes }]),
        ...(isPhone ? [] : [{ id: 'hotkeys', label: 'Keys', icon: <Keyboard size={15} />, badge: '?', onClick: () => setHotkeysOpen(true) }]),
      ]}
      onNewGame={onNewGame} onBackHome={onBackHome}
    />
  );

  const tapHex = (col: number, row: number) => {
    const key = hexKey(col, row);
    const { hexes, targets, lit } = play.marks;
    const here = [...view.units, ...view.structures].find((spot) => spot.col === col && spot.row === row);
    // A tap that does something does not open the text about the hex. Orders are given with the text in sight.
    const acts = hexes.has(key) || (here && (targets.has(here.id) || (lit.has(here.id) && view.phase !== 'order')));
    setInfoKey(acts || key === infoKey ? null : key);
    play.tapHex(col, row);
  };
  /** Whom the battle waits for. A phone without a connection says so by itself. */
  const waitingFor = players[seatToAct(state)].id;
  const away = useAwaySeats(lan.here, lan.seatOwners);
  const meStandIn = Boolean(online && lan.controlledPlayerId && players.some((p) => p.id === lan.controlledPlayerId && p.standIn));
  const goneOpponent = meStandIn && !over && waitingFor !== lan.controlledPlayerId
    ? players.find((p) => p.id === waitingFor && !p.standIn && away.has(p.id)) ?? null
    : null;
  const handStandIn = (id: string, on: boolean) => mutateShared((s) => {
    const changed = setStandIn(s, id, on);
    return changed.ok ? changed.state : s;
  }, () => true, true);
  const table: HothTableView = {
    state: view, seat, reader, play, line, menu, infoKey, telling: Boolean(beat), result, onSheet: setSheet, onHelp: setHelp, onTakeSeat,
    onCard: (uid, side) => setCard({ uid, side }),
    board: {
      state: view, marks: play.marks, trail, shot: shotOnMap(view, roll), hold: (showScene && !peeking) || Boolean(cover), infoKey, onHex: isTv ? undefined : tapHex,
      dealt: { className: setup.waveClass('units', 'drop'), style: (i) => setup.itemStyle('units', i, 45) },
    },
  };

  return (
    <div className={isTv ? 'hoth-tv' : `hoth-shell ${isPhone ? 'is-phone' : 'is-desk'}`} style={isTv ? undefined : { backgroundImage: `url(${HOTH_TABLE_IMG})` }}>
      <div className="hoth-away-stack">
        <AwayNote
          lan={lan} seats={players} waitingFor={over || waitingFor === lan.controlledPlayerId ? null : waitingFor}
          onStandIn={handStandIn}
        />
        {goneOpponent && (
          <div className="tc-note" role="status">
            <Hourglass size={22} aria-hidden="true" />
            <p><b>Waiting for {goneOpponent.name}</b> Their phone is asleep or offline.</p>
            <button type="button" onClick={() => handStandIn(goneOpponent.id, true)}>Let the computer play for {goneOpponent.name}</button>
          </div>
        )}
      </div>
      {isTv ? (
        <HothTvTable view={table} roomId={lan.roomId!} connected={lan.connected} story={told} showJoin={showJoin} onShowJoin={setShowJoin} />
      ) : isPhone ? (
        <HothPhone view={table} setup={setup} hasTv={sharedBoard && !lan.hostGone} onGoOn={silent && beat ? close : undefined} />
      ) : (
        <HothDesk view={table} setup={setup} />
      )}

      <SetupStageToast setup={setup} />
      <Moment
        id={begun ? 'start' : 'setup'} theme="ice" hold={setup.isAnimating || covered}
        title={state.active === reader ? 'You begin!' : `${players[state.active].name} begins!`} text={`${goalOf(0)} ${goalOf(1)}`}
      />
      <Moment
        id={almost.join()} theme="ice" hold={almost.length === 0 || covered}
        title={almost.length === 2 ? '1 more medal wins, for both of you!' : `1 more medal, and ${nameOf(almost[0] ?? 0) === 'You' ? 'you win' : `${nameOf(almost[0] ?? 0)} wins`}!`}
      />

      <Moment
        id={lan.hostGone ? 'gone' : 'there'} theme="ice" hold={!sharedBoard || isTv || covered}
        title={lan.hostGone ? 'The big screen is gone' : 'The big screen is back'} text={lan.hostGone ? 'The battle goes on here.' : 'Look there again when somebody fires.'}
      />

      {openRoll && play.canAct && !sceneRoll && !diceAside && <RollAgainDialog key={openRoll.rollId} title={rollStory(view, openRoll, reader).title} roll={openRoll} dice={play.dice} rolls={silent} onClose={() => setDiceAside(true)} />}
      {openRoll && play.canAct && !sceneRoll && diceAside && <button type="button" className="hoth-btn is-main hoth-dice-back" onClick={() => setDiceAside(false)}>Back to your dice</button>}
      {play.question && <AskFirst title={play.question.title} yes={play.question.yes} theme="ice" onYes={play.question.run} onNo={() => play.setQuestion(null)}>{play.question.text}</AskFirst>}

      {sheet === 'overview' && <OverviewSheet state={view} reader={reader} onLog={() => setSheet('log')} onClose={() => setSheet(null)} />}
      {sheet === 'log' && <LogSheet state={view} reader={reader} onClose={() => setSheet(null)} />}
      {sheet === 'cards' && seat !== null && <CardsSheet state={view} reader={reader} seat={seat} onCard={table.onCard} onClose={() => setSheet(null)} />}
      {sheet === 'support' && seat !== null && <SupportSheet play={play} side={players[seat].side} onCard={table.onCard} onClose={() => setSheet(null)} />}
      {card && <CardSheet uid={card.uid} side={card.side} onClose={() => setCard(null)} />}

      {cover}
      {over && settled && !looking && (
        <HothResult state={state} reader={reader} fresh={endedHere} onLook={() => setLooking(true)}>
          <NextGame lan={lan} seats={players} onLocal={onAgain} theme="ice" tv={isTv} />
          {online ? <p className="hoth-result-hint">You can change the mission and the sides in the waiting room.</p> : <button type="button" className="hoth-btn" onClick={onNewGame}>Another mission</button>}
        </HothResult>
      )}
      {sceneRoll ? (
        <RollScene key={`roll ${(sceneRoll.rollId ?? 0) - (sceneRoll.again ? 1 : 0)}`} {...scene} state={beat ? after : view} roll={sceneRoll} dice={!beat && play.canAct ? play.dice : null} />
      ) : showScene && beat?.kind === 'news' && (
        <NewsScene key={`news ${beat.news.id}`} {...scene} state={after} news={beat.news} />
      )}
      {hotkeysOpen && <HotkeysGuideModal title="Keys" subtitle={isTv ? 'For the TV. Everybody plays on their phone.' : undefined} accentColor="#7dd3fc" shortcuts={isTv ? TV_HOTKEYS : HOTKEYS} onClose={() => setHotkeysOpen(false)} />}
      <HothHelp topic={help} onChange={setHelp} />
    </div>
  );
};
