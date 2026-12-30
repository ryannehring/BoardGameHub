import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Keyboard, Mountain, Package, Pickaxe, ScrollText, ShoppingBag, Sparkles, UserPlus, Users } from 'lucide-react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import { holdTaps } from '../../hub/taps';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useMediaQuery } from '../../hub/useViewport';
import { playComputerStep } from './ai';
import { DRILLERS_ASSETS } from './assets';
import { getDrillerCardDef, MECH_BY_ID } from './data';
import { DiggerImg, OreImg, Points } from './DrillerArt';
import { Actions, Console, Counts, Hand, Machines, NextCard, NextChips, RemoveChip, type Commands, type SheetKind } from './DrillersDock';
import { Log, Players, SellAll, Shop, useSlots } from './DrillersRail';
import { DrillersRules } from './DrillersRules';
import { DiggerPanel, DrillersSheets } from './DrillersSheets';
import {
  activateFreeMoveUp, breakBarrier, completeUpkeep, drillCorridor, finishOperations, finishSurfacing, getActivePlayer, getAvailableBatteryTiles, getCargoCap, getDrives, getProgressUsage, mineMineral,
  moveMech, sellAllMineralsOnSurface, setStandIn,
} from './engine';
import { DRILLERS_GUIDE } from './guide';
import { MineBoard } from './MineBoard';
import {
  againText, digQuestion, driveWhy, endQuestion, finalRows, isLastRound, isLastTurn, momentText, newsFor, nextIsDue, nextLabel, nowText, sellQuestion, tieText, winnersOf, type Question,
} from './tell';
import type { DrillerLogEntry, DrillerMoment, DrillerPlayer, DrillersState } from './types';

/** A page at a time, on phones and on a tablet held upright. The CSS learns it from data-phone. */
const PHONE = '(max-width: 920px), (max-height: 500px) and (orientation: landscape)';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['↑', '↓'], label: 'Drive up or down' },
  { keys: ['1', '…', '9'], label: 'Play a card, or keep it at the end of your turn' },
  { keys: ['Shift', '1', '…', '9'], label: 'Burn a card for fuel' },
  { keys: ['M', 'D', 'A'], label: 'Pay fuel for a Move or a Drill, or use what only your digger can do' },
  { keys: ['Enter'], label: 'The button at the top right: go on' },
  { keys: ['S', 'C', 'L'], label: 'The shop, the players, or what happened' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['P'], label: 'Look at the board while a pop-up is open' },
  { keys: ['Esc'], label: 'Close' },
  { keys: ['?'], label: 'This list' },
];

/** Each line stays long enough to be read. */
const SETUP_LINE_MS = 1100;
const SETUP_WAVES = [
  { id: 'board', label: 'The mine opens', delayMs: 0 },
  { id: 'mine', label: 'Two floors are open, four are closed', delayMs: SETUP_LINE_MS },
  { id: 'diggers', label: 'Everybody starts on the Surface', delayMs: 2 * SETUP_LINE_MS },
  { id: 'hand', label: 'Everybody gets three cards', delayMs: 3 * SETUP_LINE_MS },
];

/** For each step of a computer player: long enough for a digger to drive, and for the eye to go with it. */
const COMPUTER_STEP_MS = 1500;
/** The digger arrives first, and then the pop-up tells about it. */
const SCENE_AFTER_MS = 900;
/** The same button twice in a row, where the second time costs again, was one tap too many. */
const SAME_BUTTON_MS = 450;
const HINT_MS = 5000;
/** As long as <Moment> shows it. */
const lineMs = ({ title, text }: { title: string; text: string }): number => 900 + readingMs(`${title} ${text}`);

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

type View = 'mine' | 'digger' | 'shop' | 'players' | 'log';
const VIEWS: readonly { id: View; label: string; Icon: typeof Mountain }[] = [
  { id: 'mine', label: 'Mine', Icon: Mountain },
  { id: 'digger', label: 'Digger', Icon: Pickaxe },
  { id: 'shop', label: 'Shop', Icon: ShoppingBag },
  { id: 'players', label: 'Players', Icon: Users },
  { id: 'log', label: 'Log', Icon: ScrollText },
];

const ScenePicture: React.FC<{ state: DrillersState; hero: DrillerPlayer; moment: DrillerMoment }> = ({ state, hero, moment }) => {
  const floor = moment.kind === 'barrier' ? state.floors.find((f) => f.barrier?.id === moment.tileId) : undefined;
  return (
    <div className="dr-scene">
      <DiggerImg mechId={hero.mechId} robot={hero.isCorpBot} size={130} />
      {floor && <span>{floor.minerals.map((m, i) => <OreImg key={i} mineral={m} size={44} />)}</span>}
      {floor?.barrier && <Points n={floor.barrier.vp} />}
    </div>
  );
};

interface DrillersTableProps {
  state: DrillersState;
  lan: ReturnType<typeof useLanRoom<DrillersState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const DrillersTable: React.FC<DrillersTableProps> = ({ state, lan, onNewGame, onBackHome, onSit }) => {
  const isPhone = useMediaQuery(PHONE);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('drillers');
  const tips = useFirstTimeTips('drillers');
  const root = useRef<HTMLDivElement>(null);
  const { players, phase, turn, seed, log } = state;
  const playing = !state.finished;
  const active = getActivePlayer(state);

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = players.filter((p) => !p.isAI || p.standIn);
  const shared = !online && people.length > 1;
  const { holder, cover } = useHandOver(playing && !active.isAI ? active : null, shared, 'industrial', seed);
  const meId = online ? lan.controlledPlayerId : shared ? holder : people[0]?.id ?? null;
  const me = players.find((p) => p.id === meId) ?? null;
  const isMyTurn = playing && active === me && !active.isAI;
  const digging = isMyTurn && phase === 'operations';
  const shopping = isMyTurn && phase === 'surfacing';
  /** "You" is only clear on a device of one's own. */
  const youId = shared ? null : meId;
  const nameOf = (p: DrillerPlayer) => (p.id === youId ? 'You' : p.name);
  useTableTurn({ mine: isMyTurn, online, name: 'Drillers' });
  /** Buttons come or go where the finger is, because somebody else has ended their turn or the phase changed. */
  const step = `${turn} ${phase}`;
  useLayoutEffect(() => holdTaps(), [isMyTurn, step]);
  /** The winner has been named here, so the rest of the table may say it as well. */
  const [counted, setCounted] = useMatchMemory('drillers.counted', seed, false);
  const finalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (playing || counted || !finalRef.current) return;
    const node = finalRef.current;
    const check = () => {
      if (node.querySelector('.fc-root[data-over], .fc-back')) setCounted(true);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-over'] });
    return () => observer.disconnect();
  }, [playing, counted]);

  // ---- What is open on this screen ----
  const [view, setView] = useState<View>(shopping ? 'shop' : 'mine');
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [question, setQuestion] = useChoice<(Question & { onYes: () => void }) | null>(step, null);
  const [hint, setHint] = useChoice<{ text: string; at: number } | null>(step, null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [peeking, setPeeking] = useState(false);
  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => setHint(null), HINT_MS);
    return () => window.clearTimeout(timer);
  }, [hint]);
  /** These make a move, so they are gone with the turn. */
  const open = sheet && !isMyTurn && ['battery', 'ore', 'remove', 'refresh', 'overdrive'].includes(sheet.kind) ? null : sheet;
  const slots = { basic: useSlots(state.basicShop), advanced: useSlots(state.advancedShop) };

  /** Nobody has moved yet: the mine is laid out in front of everybody, and not behind "Pass it to Ann". */
  const fresh = turn === 1 && !log.some((e) => e.playerId);
  const setup = useSetupChoreography({ matchKey: cover ? null : String(seed), waves: SETUP_WAVES, enabled: fresh, settleDurationMs: SETUP_LINE_MS });
  /** The setup begins only after the first picture. */
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  // ---- Moves ----
  const lastTap = useRef({ key: '', at: 0 });
  const act = (key: string, update: (now: DrillersState) => DrillersState) => {
    const at = performance.now();
    if (lastTap.current.key === key && at - lastTap.current.at < SAME_BUTTON_MS) return;
    lastTap.current = { key, at };
    setHint(null);
    lan.mutateShared(
      // The turn may be over by the time this arrives: then it must not move for somebody else.
      (now) => (getActivePlayer(now).id === meId && !getActivePlayer(now).isAI ? update(now) : now),
      (then, now) => then.turn === now.turn && then.phase === now.phase,
    );
  };
  const ask = (about: Question | null, onYes: () => void) => (about ? setQuestion({ ...about, onYes }) : onYes());
  /** The line on top answers a tap that does nothing. */
  const say = (text: string) => setHint({ text, at: performance.now() });
  const commands: Commands = { act, hint: say, open: setSheet, askOverdrive: tips.isNew('overdrive') };
  const next = () => ask(endQuestion(state, active), () => {
    const end = phase === 'operations' ? finishOperations : phase === 'surfacing' ? finishSurfacing : (now: DrillersState) => completeUpkeep(now);
    // After a last turn, nobody needs to choose what to keep.
    act('next', isLastTurn(state) ? (now) => completeUpkeep(end(now)) : end);
    setView(digging && active.floor === 0 ? 'shop' : 'mine');
  });
  const drive = (way: 'up' | 'down') => {
    if (!digging) return;
    const ways = getDrives(state);
    if (!ways[way]) return say(driveWhy(state, active, way));
    act(`drive ${way}`, (now) => (way === 'up' && getDrives(now).freeUp ? activateFreeMoveUp(now) : moveMech(now, way)));
  };
  const take = (floor: number, index: number) => {
    const id = state.floors[floor - 1].oreIds?.[index];
    act(`take ${id ?? index}`, (now) => mineMineral(now, floor, id === undefined ? index : now.floors[floor - 1].oreIds?.indexOf(id) ?? -1));
  };
  const sellAll = () => ask(sellQuestion(state, active, active.cargo), () => act('sell', sellAllMineralsOnSurface));

  // ---- The big moments. A page that has just been opened starts with the next one. ----
  const [opened] = useState(log[0]?.id ?? 0);
  const [seen, setSeen] = useMatchMemory('drillers.seen', seed, opened);
  type BigEntry = DrillerLogEntry & { moment: DrillerMoment };
  const recent = log.filter((e): e is BigEntry => e.moment !== undefined && e.turn > turn - players.length);
  const wordsOf = (e: BigEntry) => momentText(e.moment, state, players.find((p) => p.id === e.playerId), youId);

  /** A line across the table. It leaves by itself. */
  const [line, setLine] = useState({ id: '', title: '', text: '' });
  const [lineOver, setLineOver] = useState('');
  /** Until then everybody has something to read, and the computer waits. */
  const readingUntil = useRef(0);
  const tell = (id: string, title: string, text: string) => {
    setLine({ id, title, text });
    readingUntil.current = performance.now() + lineMs({ title, text });
  };

  // Whoever has dug a tunnel sees it on the board. The others read about it.
  const told = recent.find((e) => e.id > opened && (e.moment.kind === 'tunnel' ? e.playerId !== meId : !cutscenesEnabled));
  useEffect(() => {
    if (!told || !playing) return;
    const { title, text } = wordsOf(told);
    tell(`${told.id}`, title, text);
  }, [told?.id]);

  const due = cutscenesEnabled && playing ? recent.filter((e) => e.id > seen && e.moment.kind !== 'tunnel').pop() ?? null : null;
  const lineOn = line.id !== lineOver;
  const [arrived, setArrived] = useState(0);
  useEffect(() => {
    if (due) readingUntil.current = Math.max(readingUntil.current, performance.now()) + 1.5 * SCENE_AFTER_MS;
  }, [due?.id]);
  useEffect(() => {
    if (!due || lineOn) return;
    const timer = window.setTimeout(() => setArrived(due.id), SCENE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [due?.id, lineOn]);
  const scene = due && due.id === arrived ? due : null;
  useEffect(() => {
    if (!scene) return;
    const { title, text } = wordsOf(scene);
    readingUntil.current = performance.now() + readingMs(`${title} ${text}`);
  }, [scene?.id]);
  const hero = players.find((p) => p.id === scene?.playerId) ?? active;
  const closeScene = () => {
    readingUntil.current = 0;
    setPeeking(false);
    setSeen(arrived);
  };

  const covered = Boolean((scene && !peeking) || open || question || rulesOpen || keysOpen || cover);
  const quiet = ready && !setup.isAnimating && !covered;
  useEffect(() => {
    if (!lineOn || !quiet) return;
    const timer = window.setTimeout(() => setLineOver(line.id), lineMs(line));
    return () => window.clearTimeout(timer);
  }, [lineOn, quiet, line]);

  const [begun, setBegun] = useMatchMemory('drillers.begun', seed, !fresh);
  useEffect(() => {
    if (begun || !quiet) return;
    setBegun(true);
    tell('start', active.id === youId ? 'You start!' : `${active.name} starts!`, `Whoever has the most points wins. When somebody has filled all ${state.settings.progressTrackLength} places on their track, the last round starts.`);
  }, [begun, quiet]);

  const lastTurn = isMyTurn && isLastTurn(state) && state.endgameTriggeredBy !== meId;
  const wasLast = useRef(lastTurn);
  useEffect(() => {
    if (lastTurn && !wasLast.current) tell(`last ${turn}`, youId ? 'Your last turn!' : `${active.name}, your last turn!`, 'Be on the Surface when it ends, or you lose points.');
    wasLast.current = lastTurn;
  }, [lastTurn]);

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const { mutateShared, runsComputers } = lan;
  const computerMoves = playing && active.isAI && runsComputers && !setup.isAnimating && quiet && !due;
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (getActivePlayer(now).isAI ? playComputerStep(now) : now), undefined, true);
    }, Math.max(COMPUTER_STEP_MS, readingUntil.current - performance.now()));
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, scene, due?.id, line.id, mutateShared]);

  // ---- Keyboard. The keys press the buttons on the screen, so that both always do the same. ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and dialogs have their own keys.
      if (scene || cover || keysOpen || document.querySelector('dialog[open]') || (!playing && !counted)) return;
      const key = e.key.toLowerCase();
      const press = (selector: string) => root.current?.querySelector<HTMLElement>(selector)?.click();
      if (key === '?') setKeysOpen(true);
      else if (key === 'g') setRulesOpen(true);
      else if (key === 's') setView('shop');
      else if (key === 'c') setView('players');
      else if (key === 'l') setView('log');
      else if (key === 'escape') setView('mine');
      else if (!isMyTurn) return;
      else if (key === 'arrowup' || key === 'arrowdown') {
        e.preventDefault();
        drive(key === 'arrowup' ? 'up' : 'down');
      } else if (/^Digit[1-9]$/.test(e.code)) press(`.dr-hand > li:nth-child(${e.code.slice(-1)}) ${e.shiftKey ? '.dr-burn' : ':is(.dr-play, .dr-keep, .dr-away)'}`);
      else if (key === 'm' || key === 'd' || key === 'a') press(`.dr-actions > [data-kind='${{ m: 'move', d: 'drill', a: 'ability' }[key]}']`);
      else if (key === 'enter' && !(e.target instanceof Element && e.target.closest('button, a, summary'))) next();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---- The parts of the table ----
  const menu = (
    <GameMenu
      theme="industrial" seed={seed} guide={DRILLERS_GUIDE} playing={playing} onRules={() => setRulesOpen(true)}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        ...(onSit && playing ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rules', label: isPhone ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => setRulesOpen(true) },
        ...(isPhone ? [] : [{ id: 'keys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setKeysOpen(true) }]),
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );
  const eager = players.filter((p) => p.id !== meId && lan.lobby?.again?.includes(lan.seatOwners[p.id])).map((p) => p.name);
  const turnLine = (
    <TurnLine theme="industrial" className="dr-line" mine={isMyTurn} last={lan.error ?? (hint ? null : counted ? againText(eager) : newsFor(state, meId, youId))}>
      {hint ? <b className="dr-hint" key={hint.at}>{hint.text}</b> : nowText({ state, meId, mine: isMyTurn, shared, counted })}
    </TurnLine>
  );
  const goOn = isMyTurn && <button key={phase} type="button" className={`dr-next${nextIsDue(state, active) ? ' is-go' : ''}`} onClick={next}>{nextLabel(state, active)}</button>;
  const tabs = (
    <nav className="dr-tabs" role="tablist" aria-label="The table">
      {VIEWS.filter(({ id }) => isPhone || (id !== 'mine' && id !== 'digger')).map(({ id, label, Icon }) => (
        <button
          key={id} type="button" role="tab" aria-selected={id === view || (!isPhone && id === 'shop' && (view === 'mine' || view === 'digger'))} onClick={() => setView(id)}
          data-calls={(isMyTurn && id !== view && id === (shopping ? 'shop' : 'mine')) || undefined}
        >
          <Icon size={18} aria-hidden="true" /> {label}
        </button>
      ))}
    </nav>
  );
  const page = view === 'players' ? <Players state={state} nameOf={nameOf} secret={!playing && !counted} onLook={(p) => setSheet({ kind: 'digger', playerId: p.id })} />
    : view === 'log' ? <Log state={state} youId={youId} />
    : view === 'digger' && isPhone ? <DiggerPanel state={state} player={me ?? active} own={Boolean(me && !shared)} />
    : <Shop state={state} me={me} buying={digging || shopping} slots={slots} commands={commands} onSellAll={isPhone ? undefined : sellAll} />;
  const mine = (
    <MineBoard
      state={state} me={me} digging={digging} nameOf={nameOf} hold={Boolean(scene) && !peeking} setup={setup}
      onDrive={drive} onTake={take} onMarket={() => setSheet({ kind: 'market' })} onHint={commands.hint}
      onDig={(tile) => ask(digQuestion(state, active), () => act(`dig ${tile.id}`, (now) => drillCorridor(now, tile.floor, tile.id)))}
      onBreak={(tile) => ask(digQuestion(state, active), () => act(`dig ${tile.id}`, (now) => breakBarrier(now, tile.floor)))}
    />
  );

  // ---- What somebody needs to know when it comes up for the first time. One at a time. ----
  const lessons: readonly [id: string, now: boolean, title: string, text: string][] = isMyTurn && quiet && !lineOn ? [
    ['cards', digging && active.hand.length > 0, 'Burn or play?', 'Every card can do one of two things. Burn it for fuel, or play it for what it says. With a full tank, play one first.'],
    ['dig', digging && active.floor > 0, 'Drills dig', 'One Drill takes one piece of ore. A tunnel needs more, and brings points. Tap anything in the mine to read what it is.'],
    ['full', digging && active.floor > 0 && active.dronesReady > 0 && active.cargo.length >= getCargoCap(active), 'Your storage is full', `Drive up and stop on the Surface to sell. Or ${isPhone ? 'tap “ore” below' : 'open your storage'}: a drone can sell a piece from down here.`],
    ['shop', shopping && active.cargo.length === 0, 'New cards come at once', 'What you buy goes on top of your deck, and you draw it at the end of this turn. A machine (with a green frame) works at once.'],
    ['battery', shopping && active.cargo.length === 0 && getAvailableBatteryTiles(active).length > 0, 'You have a battery', 'With it you can buy an advanced card. The tunnel it came with is worth 2 points less then.'],
    ['keep', phase === 'upkeep' && active.hand.length > 0, 'Keep a good card', 'The cards you do not keep are not lost. They come back when your deck is empty.'],
    ['track', digging && getProgressUsage(active) > 0, 'Your track', `Every tunnel takes a place on it. When somebody has filled ${state.settings.progressTrackLength} places, the last round begins.`],
  ] : [];
  const lesson = lessons.find(([id, now]) => now && tips.isNew(id));
  const tip = lesson && <div className="dr-tip tc-theme" data-theme="industrial"><CoachTip key={lesson[0]} tips={tips} id={lesson[0]} title={lesson[2]}>{lesson[3]}</CoachTip></div>;

  const now = playing && (
    <span className="dr-active" style={{ '--c': active.color } as React.CSSProperties}><DiggerImg mechId={active.mechId} robot={active.isCorpBot} size={28} /><b>{nameOf(active)}</b></span>
  );
  const roundPill = <span className="dr-pill" data-last={isLastRound(state) || undefined}>{!playing ? 'Game over' : isLastRound(state) ? 'Last round' : `Round ${state.round}`}</span>;
  const watching = <p className="dr-watching">{me ? null : shared && playing ? 'The computer goes first.' : 'Nobody’s cards are shown on this screen.'}</p>;
  const handClass = setup.waveClass('hand', 'deal');

  return (
    <div className="dr-table" ref={root} data-phone={isPhone || undefined} style={{ backgroundImage: `linear-gradient(180deg, rgba(16,18,22,0.78), rgba(14,11,16,0.88)), url(${DRILLERS_ASSETS.tabletopBg})` }}>
      <AwayNote
        lan={lan} seats={players} waitingFor={playing && active !== me ? active.id : null}
        onStandIn={(id, on) => mutateShared((s) => setStandIn(s, id, on), () => true, true)}
      />
      {isPhone ? (
        <>
          <header className="dr-topbar">{roundPill}{now}{menu}</header>
          {turnLine}
          {tabs}
          <main className="dr-stage">{view === 'mine' ? mine : <div className="dr-page" key={view}>{page}</div>}{tip}</main>
          <footer className="dr-dock">
            <Counts state={state} player={me ?? active} active={(me ?? active) === active} onStorage={() => setSheet({ kind: 'storage' })} />
            {isMyTurn && (
              <div className="dr-do" data-phase={phase}>
                {digging && <Actions state={state} me={active} digging commands={commands} />}
                {shopping && active.cargo.length > 0 && <SellAll me={active} onSell={sellAll} />}
                {goOn}
              </div>
            )}
            {me ? shopping ? (
              <div className="dr-chips">
                <NextChips me={me} commands={commands} />
                {me.hand.length > 0 && <span>Your hand:</span>}
                {me.hand.map((c) => <button key={c.uid} type="button" className="dr-chip" onClick={() => setSheet({ kind: 'card', defId: c.defId, uid: c.uid, from: 'hand' })}>{getDrillerCardDef(c.defId).name}</button>)}
              </div>
            ) : (
              <>
                {digging && <RemoveChip state={state} commands={commands} />}
                <Hand state={state} me={me} mine={isMyTurn} commands={commands} className={handClass}><NextChips me={me} commands={commands} /></Hand>
              </>
            ) : watching}
          </footer>
        </>
      ) : (
        <>
          <header className="dr-topbar">
            <strong><Pickaxe size={18} aria-hidden="true" /> Drillers</strong>
            {roundPill}
            {now}
            {playing && (
              <ol className="dr-steps" aria-label="A turn">
                {([['operations', 'Dig'], ['surfacing', 'Sell & shop'], ['upkeep', 'Keep & draw']] as const).map(([id, label], i) => <li key={id} aria-current={id === phase ? 'step' : undefined}>{i + 1}. {label}</li>)}
              </ol>
            )}
            {menu}
          </header>
          <div className="dr-ribbon">{turnLine}{goOn}</div>
          <main className="dr-stage">{mine}</main>
          <aside className="dr-rail">{tabs}<div className="dr-page" key={view}>{page}</div>{tip}</aside>
          <footer className="dr-dock">
            <Console state={state} me={me ?? active} active={(me ?? active) === active} digging={digging} title={nameOf(me ?? active)} commands={commands} />
            {me ? (
              <>
                <div className="dr-hand-area">
                  <h3>{nameOf(me) === 'You' ? 'Your cards' : `${me.name}’s cards`}{(digging || shopping) && <RemoveChip state={state} commands={commands} />}<Machines me={me} commands={commands} /></h3>
                  <Hand state={state} me={me} mine={isMyTurn} commands={commands} className={handClass} />
                </div>
                <NextCard me={me} commands={commands} />
              </>
            ) : watching}
          </footer>
        </>
      )}

      <SetupStageToast setup={setup} />
      <Moment {...line} theme="industrial" hold={!quiet} />

      {open && <DrillersSheets sheet={open} state={state} me={me} mine={isMyTurn} nameOf={nameOf} commands={{ ...commands, act: (key, update) => { if (key === 'overdrive') tips.gotIt('overdrive'); act(key, update); } }} ask={ask} onClose={() => setSheet(null)} />}
      {rulesOpen && <DrillersRules onClose={() => setRulesOpen(false)} />}
      {keysOpen && <HotkeysGuideModal title="Keys" shortcuts={HOTKEYS} onClose={() => setKeysOpen(false)} />}
      {question && (
        <AskFirst title={question.title} yes={question.yes} no={question.no} theme="industrial" onNo={() => setQuestion(null)} onYes={() => { setQuestion(null); question.onYes(); }}>{question.text}</AskFirst>
      )}
      {cover}

      {!playing && (
        <div ref={finalRef}>
          <FinalCount
            match={seed} rows={finalRows(state)} winners={winnersOf(state)} reason={tieText(state)} meId={youId} theme="industrial"
            players={players.map((p) => ({ id: p.id, name: p.name, color: p.color, image: p.isCorpBot ? undefined : DRILLERS_ASSETS.mechs[MECH_BY_ID[p.mechId].mechColor] }))}
            next={<NextGame lan={lan} seats={players} onLocal={onNewGame} theme="industrial" />}
          />
        </div>
      )}
      {scene && (
        <CombatCutsceneModal
          kicker={wordsOf(scene).kicker} title={wordsOf(scene).title} subtitle={wordsOf(scene).text} accentColor={hero.color} peekBoard={peeking} onTogglePeek={() => setPeeking((v) => !v)} onClose={closeScene}
          onDisableCutscenes={() => { setCutscenesEnabled(false); closeScene(); }}
        >
          <ScenePicture state={state} hero={hero} moment={scene.moment} />
        </CombatCutsceneModal>
      )}
    </div>
  );
};
