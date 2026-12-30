import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, ChevronRight, Crown, Hourglass, Keyboard, ScrollText, Sparkles, UserPlus } from 'lucide-react';
import { readingMs } from '../../../hub/autoCloseCutscenes';
import { HotkeysGuideModal } from '../../../hub/CombatCutsceneShell';
import { GameMenu } from '../../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory, type FirstTimeTips } from '../../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../../hub/tableCoach';
import { holdTaps } from '../../../hub/taps';
import { useAwaySeats } from '../../../hub/useAwaySeats';
import { useGlide } from '../../../hub/useGlide';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography } from '../../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../../hub/useTabletopPreferences';
import { useIsPhone } from '../../../hub/useViewport';
import { listNames } from '../../../hub/words';
import { cardName, curseShort, ED_ASSETS, ETERNAL_BY_ID, presetById, ROW_IDS, stageTitle } from '../data';
import {
  abilityIdle, activeCurses, apply, discProblem, foreseeLoss, legalActions, legalFaces, revivedSlots, stageOf, takeAiTurn, type RevivedSlot,
} from '../engine';
import { EternalHelpCard, type HelpTarget } from '../EternalHelpCard';
import { guideFor } from '../guide';
import { StageStrip, taskText, type TaskPage } from '../StagePanels';
import { curseLine, cursesNow, endText, goalCount, goalText, lossAheadText, newsFor, nowText, riverText, warningsFor, waysFor } from '../tell';
import type { Action, Card, EternalState, RowId } from '../types';
import { ETERNAL_DECKS_SETUP_WAVES, ETERNAL_HOTKEYS, GAME_ID, laneProblem, picturesAhead, SETUP_LINE_MS, THEME } from '../viewHelpers';
import { Lane, Partners, River } from './EternalBoard';
import { Dock, jewelPlan, NOTHING, openSets, type Pick } from './EternalDock';
import { AwakeList, DiscSheet, GoalSheet, LogSheet, PileSheet, Sheet } from './EternalModals';
import { EternalResult } from './EternalResult';
import { EternalScene } from './EternalScene';

/** For each step of a computer partner: long enough for a card to travel, and for the eye to go with it. */
const CARD_MS = 2000;
const CHOICE_MS = 1200;
/** In a room, one device must not hold up the others for long with a scene that nobody closes. */
const SCENE_WAIT_MS = 8000;
/** The card lands first, and then the scene tells what came of it. */
const SCENE_AFTER_MS = 900;
const RESULT_AFTER_MS = 1600;
const NOTE_MS = 3500;

type Page = { kind: 'help'; target: HelpTarget } | { kind: 'task'; of: TaskPage } | { kind: 'goal' | 'discs' | 'log' | 'used' | 'awake' | 'hearts' | 'river' | 'keys' };
interface Question { action: Action; title: string; text: string; yes: string }

/** One thing at a time, where it first matters. */
function Tips({ state, tips }: { state: EternalState; tips: FirstTimeTips }) {
  const player = state.players[state.active]!;
  const hand = player.hand;
  const curse = activeCurses(state).map(({ eternal }) => ETERNAL_BY_ID[eternal]).find((et) => !et.power);
  const tip: [id: string, title: string, text: string] | null = tips.isNew('card')
    ? ['card', 'Play a card', 'Tap one in your hand. The lanes where it fits light up, and the others say why it does not fit.']
    : curse && tips.isNew('curse')
    ? ['curse', `A curse works: ${curseShort(curse).toLowerCase()}`, 'It stops these cards on every lane, for everybody. A Jewel ends it: pay with a set of cards.']
    : hand.some((card) => !waysFor(state, card).lanes.length && waysFor(state, card).river) && tips.isNew('river')
    ? ['river', 'A card that does not fit', `Put it in the River${state.hearts && state.players.length > 1 ? ', or pass it to somebody for a Heart' : ''}. But look how full the River is.`]
    : (state.turn ?? 0) > 0 && !state.solo && !discProblem(state, 0) && !player.discs.some(Boolean) && tips.isNew('discs')
    ? ['discs', 'Point, do not tell', 'Never say your numbers. Put a disc on a lane instead: there you have something good.']
    : null;
  return tip && <div className="ed-tip tc-theme" data-theme={THEME}><CoachTip key={tip[0]} tips={tips} id={tip[0]} title={tip[1]}>{tip[2]}</CoachTip></div>;
}

interface EternalTableProps {
  state: EternalState;
  lan: ReturnType<typeof useLanRoom<EternalState>>;
  onNewGame: () => void;
  /** The same match once more, without a room. */
  onAgain: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export function EternalTable({ state, lan, onNewGame, onAgain, onBackHome, onSit }: EternalTableProps) {
  const isPhone = useIsPhone();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference(GAME_ID);
  const tips = useFirstTimeTips(GAME_ID);
  const { players, active, pending, seed, outcome, solo } = state;
  const playing = !outcome;
  const actor = players[active]!;
  const online = Boolean(lan.roomId);

  /** Nobody has moved yet: the table is laid out in front of everybody. */
  const fresh = !state.turn && !state.last && ROW_IDS.every((row) => !state.rows[row].cards.length && !state.rows[row].lap);
  const setup = useSetupChoreography({ matchKey: String(seed), waves: ETERNAL_DECKS_SETUP_WAVES, enabled: fresh, settleDurationMs: SETUP_LINE_MS });

  // ---- Scenes, one after the other. A page that has just been opened starts with the next one. ----
  const newest = state.eventSeq ?? 0;
  const [seen, setSeen] = useMatchMemory('eternal-decks.seen', seed, newest);
  const untold = (state.events ?? []).filter((event) => event.id > seen && (cutscenesEnabled || event.kind === 'hands')).sort((a, b) => a.id - b.id);
  const next = untold[0] ?? null;
  const [dueScene, setDueScene] = useState(0);
  const [peek, setPeek] = useState(false);
  const scene = next?.id === dueScene ? next : null;
  useEffect(() => {
    if (!next) {
      if (newest > seen) setSeen(newest);
      return;
    }
    const timer = window.setTimeout(() => setDueScene(next.id), SCENE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [next?.id, newest, seen]);
  const closeScene = () => {
    setPeek(false);
    if (scene) setSeen(scene.id);
  };

  // ---- Who is at this device ----
  const people = players.filter((p) => !p.ai || p.standIn);
  const shared = !online && !solo && people.length > 1;
  const { holder, cover } = useHandOver(
    shared && playing && !actor.ai && !setup.isAnimating && !next ? { id: String(active), name: actor.name } : null, shared, THEME, seed,
  );
  const held = online ? lan.controlledPlayerId : shared ? holder : String(solo ? active : people[0]?.id ?? 0);
  /** Whose cards are on this screen. Nobody’s for somebody who only watches. */
  const seat = held === null ? null : Number(held);
  /** "You" is only clear on a device of one’s own. */
  const you = shared || solo ? null : seat;
  const watching = online && seat === null;
  const mine = playing && seat === active && !actor.ai && !setup.isAnimating;
  useTableTurn({ mine, online, name: 'Eternal Decks' });
  // Other buttons lie under the finger now.
  useLayoutEffect(() => holdTaps(), [mine, pending?.kind]);

  // ---- What is chosen on this screen. It is over as soon as the turn goes on. ----
  const step = [state.turn, active, pending?.kind, mine].join();
  const [chosen, setChosen] = useState({ step, pick: NOTHING });
  const pick = chosen.step === step ? chosen.pick : NOTHING;
  const choose = (patch: Partial<Pick>) => setChosen({ step, pick: { ...pick, ...patch } });
  const [asked, setAsked] = useState<{ step: string; question: Question } | null>(null);
  const question = asked?.step === step ? asked.question : null;
  const [said, setSaid] = useState<{ step: string; text: string } | null>(null);
  const note = said?.step === step ? said.text : null;
  const setNote = (text: string) => setSaid({ step, text });
  useEffect(() => {
    if (!said) return;
    const timer = window.setTimeout(() => setSaid(null), NOTE_MS);
    return () => window.clearTimeout(timer);
  }, [said]);
  const hand = mine ? actor.hand : [];
  const picked = hand.find((card) => card.id === pick.card) ?? null;
  /** The card that may go on the table: not while the question is who gets it. */
  const placing = pick.passing ? null : picked;
  const jewel = mine && !pending ? jewelPlan(state, pick) : null;

  const [page, setPage] = useState<Page | null>(null);
  const help = (target: HelpTarget) => setPage({ kind: 'help', target });
  const close = () => setPage(null);

  // ---- Moves ----
  const { mutateShared, runsComputers } = lan;
  const send = (action: Action) => mutateShared(
    // The turn may be over by the time this arrives: then it must not move for somebody else.
    (now) => (!now.outcome && now.active === seat && !now.players[now.active]!.ai ? apply(now, action) : now),
    (then, now) => now.turn === then.turn && now.active === then.active && now.pending?.kind === then.pending?.kind,
  );
  const act = (action: Action) => {
    if (!mine) return;
    if (action.type === 'disc') tips.gotIt('discs');
    try {
      apply(state, action);
    } catch (problem) {
      setNote((problem as Error).message);
      return;
    }
    const end = foreseeLoss(state, action);
    // With no way out there is nothing to ask.
    if (end && legalActions(state).some((other) => !foreseeLoss(state, other))) {
      setAsked({ step, question: { action, title: 'This loses the match', text: lossAheadText(state, end), yes: 'Do it anyway' } });
      return;
    }
    const idle = action.type === 'ability' && picked && abilityIdle(state, picked);
    if (idle) setAsked({ step, question: { action, title: 'Nothing would happen', text: `${idle} The card would be used up, and your turn would be over.`, yes: 'Use it anyway' } });
    else send(action);
  };
  const tapCard = (card: Card) => {
    if (!mine || (pending && pending.kind !== 'second')) help({ kind: 'card', card });
    else if (!pick.paying) choose({ ...NOTHING, card: pick.card === card.id ? null : card.id });
    else if (card.kind === 'skull') setNote('A Skull cannot pay for a Jewel.');
    else choose({ paying: pick.paying.includes(card.id) ? pick.paying.filter((id) => id !== card.id) : [...pick.paying, card.id] });
  };
  const playOn = (row: RowId) => {
    if (!picked) return;
    const faces = legalFaces(state, picked, row);
    if (faces.length > 1) choose({ aim: row, passing: false });
    else act({ type: 'field', cardId: picked.id, row, face: faces[0] });
  };
  const tapEmpty = (row: RowId) => {
    if (picked) setNote(state.rows[row].closed ? 'This lane is finished.' : `${cardName(picked)} does not fit here. ${laneProblem(state, picked, row) ?? ''}.`);
    else if (!pending) setNote(pick.paying ? 'Pay with cards of your hand.' : 'First tap a card of your hand.');
  };

  // ---- Computer partners. One device moves them: the host’s, or another one while the host is gone. ----
  const computerMoves = playing && actor.ai && runsComputers && !setup.isAnimating;
  useEffect(() => {
    if (!computerMoves) return;
    const pause = pending ? CHOICE_MS : CARD_MS;
    const since = Date.now();
    let waited = false;
    let timer = window.setTimeout(function go() {
      // On one device somebody may be reading. In a room only a scene counts, which the others see as well.
      const busy = document.querySelector(online ? '.ed-scene' : '[aria-modal="true"], dialog[open]') !== null && (!online || Date.now() - since < SCENE_WAIT_MS);
      if (busy || waited) {
        waited = busy;
        timer = window.setTimeout(go, busy ? 400 : pause);
        return;
      }
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (!now.outcome && now.players[now.active]!.ai ? takeAiTurn(now) : now), undefined, true);
    }, pause);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, mutateShared]);

  // ---- The end: first what the last move brought, then the result ----
  const [resultDue, setResultDue] = useState(Boolean(outcome));
  const [looking, setLooking] = useMatchMemory('eternal-decks.looking', seed, false);
  useEffect(() => {
    if (!outcome || next || resultDue) return;
    const timer = window.setTimeout(() => setResultDue(true), RESULT_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [outcome, next, resultDue]);
  const over = Boolean(outcome) && resultDue && !next;

  // ---- The pieces ----
  const covered = (scene !== null && !peek) || Boolean(cover) || (over && !looking);
  const boardRef = useRef<HTMLDivElement>(null);
  useGlide(boardRef, seed, { hold: covered });
  const lastId = state.last?.ids.join();
  useEffect(() => {
    if (!state.last || covered) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    boardRef.current?.querySelector(`[data-row="${state.last.at}"]`)?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }, [lastId, covered]);
  useEffect(() => { for (const src of picturesAhead(state)) Object.assign(new Image(), { fetchPriority: 'low', src }); }, [seed]);
  const [begun, setBegun] = useMatchMemory('eternal-decks.begun', seed, !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  const momentTitle = players[0]!.id === you ? 'You start!' : `${players[0]!.name} starts!`;
  const momentText = `${goalText(state)} All of you, together.`;
  const [momentDone, setMomentDone] = useState(begun);
  const momentWaiting = !momentDone && begun && !(setup.isAnimating || covered || page !== null);
  useEffect(() => {
    if (!momentWaiting) return;
    const ms = 900 + readingMs(`${momentTitle} ${momentText}`) + 150;
    const timer = window.setTimeout(() => setMomentDone(true), ms);
    return () => window.clearTimeout(timer);
  }, [momentWaiting, momentTitle, momentText]);

  // ---- Keyboard ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and dialogs have their own keys.
      if (covered || page || scene || document.querySelector('dialog[open]')) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') return choose(NOTHING);
      if (key === '?') return setPage({ kind: 'keys' });
      if (key === 'g') return help({ kind: 'guide', tab: 'rules' });
      if (key === 's') return setPage({ kind: 'goal' });
      if (key === 'l') return setPage({ kind: 'log' });
      if (key === 'c') return toggleCutscenes();
      if (!mine) return;
      const card = hand[Number(key) - 1];
      if (card) return tapCard(card);
      if (key === 'j' && !pending && openSets(state).length) return choose({ ...NOTHING, paying: [] });
      const row = ({ t: 'top', m: 'mid', b: 'bot' } as const)[key as 't'];
      if (row && picked && waysFor(state, picked).lanes.includes(row)) playOn(row);
      else if (row && pending?.kind === 'camp' && pending.options.includes(row)) act({ type: 'camp', row });
      else if (key === 'r' && picked && waysFor(state, picked).river) act({ type: 'river', cardId: picked.id });
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // ---- The parts of the table ----
  const table = state.stage ? stageTitle(state.stage, state.mode) : presetById(state.preset).name;
  const goalEvent = stageOf(state) === 'A' ? 'star' : 'key';
  const goal = goalCount(state, untold.filter((event) => event.kind === goalEvent).length);
  const away = useAwaySeats(lan.here, lan.seatOwners);
  const meSeat = online ? players.find((p) => String(p.id) === lan.controlledPlayerId) : null;
  const goneActive = online && playing && active !== seat && !actor.standIn && !actor.ai && away.has(String(active)) ? actor : null;
  const showBothAway = Boolean(meSeat?.standIn && goneActive);
  // In the middle of a choice, only what ends the match is worth a word.
  const warning = warningsFor(state, you, mine).find(({ tone }) => tone === 'danger' || !pending);
  const before = seat === null ? [] : Array.from({ length: (seat - active + players.length) % players.length }, (_, i) => players[(active + i) % players.length]!.name);
  const awake = revivedSlots(state).length > 0;
  const chip = ({ ref, slot }: RevivedSlot) => {
    const et = ETERNAL_BY_ID[slot.eternal];
    return (
      <button key={ref} type="button" className="ed-chip" data-tone={slot.jewel ? undefined : et.power ? 'help' : 'curse'} onClick={() => help({ kind: 'eternal', id: slot.eternal })}>
        <img src={ED_ASSETS.eternal(slot.eternal)} alt="" draggable={false} />
        <span><b>{et.name}</b> <small>{slot.jewel ? 'Sealed' : curseShort(et)}</small></span>
      </button>
    );
  };

  const stageStrip = (all: boolean) => <StageStrip game={state} viewer={you} seat={seat} chip={chip} onTask={(of) => setPage({ kind: 'task', of })} all={all} />;

  return (
    <div className="ed ed-match" data-testid="ed-root">
      <header className="ed-bar">
        <strong>Eternal Decks</strong>
        <span className="ed-bar-stage">{table}</span>
        <button type="button" className="ed-goal-btn" aria-label={`Your goal: ${goal.text}`} data-testid="ed-goal" onClick={() => setPage({ kind: 'goal' })}>
          <img src={goal.what === 'Stars' ? ED_ASSETS.tokens.star : ED_ASSETS.tokens.key('yellow')} alt="" draggable={false} /><b>{goal.now} of 4</b><span>{goal.what}</span>
        </button>
        <button type="button" className="ed-hearts" aria-label={`${state.hearts} of 3 Hearts`} onClick={() => setPage({ kind: 'hearts' })}>
          {[0, 1, 2].map((i) => <img key={i} src={ED_ASSETS.tokens.heart} alt="" draggable={false} data-gone={i >= state.hearts || undefined} />)}
        </button>
        <button type="button" className="ed-log-btn" aria-label="What happened so far" onClick={() => setPage({ kind: 'log' })}><ScrollText size={19} aria-hidden="true" /><span>What happened</span></button>
        <GameMenu
          theme={THEME} seed={seed} guide={guideFor(stageOf(state))} playing={playing} onRules={() => help({ kind: 'guide', tab: 'rules' })}
          lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
          infoItems={[{ id: 'stage', icon: <Sparkles size={15} />, label: table }]}
          actions={[
            ...(onSit && playing ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
            { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
            { id: 'rules', label: isPhone ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => help({ kind: 'guide', tab: 'rules' }) },
            ...(isPhone ? [] : [{ id: 'keys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setPage({ kind: 'keys' }) }]),
          ]}
          onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
        />
      </header>

      <div className="ed-say">
        <TurnLine theme={THEME} className="ed-line" mine={mine} last={lan.error ?? note ?? (picked || jewel || (mine && pending) ? null : watching ? newsFor(state, null, null) : newsFor(state, you, seat))}>
          {over ? endText(state, you).title : nowText({
            state, mine, watching, shared, picked, setup: setup.isAnimating, passing: pick.passing,
            jewel: jewel && { cards: jewel.cards.length, sets: jewel.sets.length, chosen: jewel.chosen !== null },
          })}
        </TurnLine>
        {warning && <p className="ed-warning" data-tone={warning.tone} role="status">{warning.text}</p>}
        <div className="ed-away">
          <AwayNote
            lan={lan} seats={players.map(({ id, name, standIn }) => ({ id: String(id), name, standIn }))} waitingFor={playing && active !== seat ? String(active) : null}
            onStandIn={(id, on) => mutateShared((now) => apply(now, { type: 'stand-in', seat: Number(id), on }), () => true, true)}
          />
          {showBothAway && goneActive && (
            <div className="tc-note" role="status">
              <Hourglass size={22} aria-hidden="true" />
              <p><b>Waiting for {goneActive.name}</b> Their phone is asleep or offline.</p>
              <button type="button" onClick={() => mutateShared((now) => apply(now, { type: 'stand-in', seat: goneActive.id, on: true }), () => true, true)}>Let the computer play for {goneActive.name}</button>
            </div>
          )}
        </div>
      </div>

      <main className="ed-main">
        {mine && !pending && !picked && !jewel && !covered && !warning && momentDone && <Tips state={state} tips={tips} />}
        {awake && (
          <button type="button" className="ed-curse-line" data-calm={!cursesNow(state, seat ?? active).length || undefined} onClick={() => setPage({ kind: 'awake' })}>
            <span>{curseLine(state, seat ?? active)}</span><ChevronRight size={18} aria-hidden="true" />
          </button>
        )}
        <div className="ed-board" ref={boardRef}>
          {ROW_IDS.map((row, i) => (
            <Lane
              key={row} state={state} row={row} seat={seat} me={you} mine={mine} picked={placing} aimed={pick.aim === row}
              onPlay={playOn} onCover={(at, index) => picked && act({ type: 'field', cardId: picked.id, row: at, index })} onSwap={(at, index) => act({ type: 'swap', row: at, index })}
              onCamp={(at) => act({ type: 'camp', row: at })} onEmpty={tapEmpty} onHelp={help}
              className={setup.waveClass('lanes', 'slide')} style={setup.itemStyle('lanes', i, 120)} sleepClass={setup.waveClass('eternals', 'drop')}
            />
          ))}
          <River
            state={state} seat={seat} me={you} picked={placing} onPut={() => picked && act({ type: 'river', cardId: picked.id })} onInfo={() => setPage({ kind: 'river' })} onHelp={help}
            className={setup.waveClass('lanes', 'slide')} style={setup.itemStyle('lanes', 3, 120)}
          />
        </div>
        <aside className="ed-side">
          <Partners
            state={state} seat={seat} open={Boolean(solo) || state.reveal} onDraw={mine ? (at) => act({ type: 'solo-draw', seat: at }) : null}
            className={setup.waveClass('hand', 'slide')} style={setup.itemStyle('hand', 0, 90)}
          />
          <section className="ed-awake-box" aria-label="Awake Eternals"><AwakeList state={state} seat={seat ?? active} onOpen={(id) => help({ kind: 'eternal', id })} /></section>
          {stageStrip(false)}
        </aside>
      </main>

      {seat === null ? (
        <section className="ed-dock is-empty">
          <p>{watching ? 'You are watching. Nobody’s cards are shown here.' : 'Nobody’s cards are shown yet.'}</p>
          {onSit && playing && <button type="button" className="ed-btn is-go" onClick={onSit}>Take a seat</button>}
        </section>
      ) : (
        <Dock
          state={state} me={you} seat={seat} mine={mine} title={seat === you ? 'Your hand' : `${players[seat]!.name}’s hand`}
          wait={!playing || !before.length ? '' : players[seat]!.standIn ? 'The computer plays for you.' : `${seat === you ? 'You play' : `${players[seat]!.name} plays`} after ${listNames(before)}.`}
          covered={covered} pick={pick} jewel={jewel} onPick={choose} act={act} onTap={tapCard} onHelp={help} onDiscs={() => { tips.gotIt('discs'); setPage({ kind: 'discs' }); }} onPile={() => setPage({ kind: 'used' })}
          className={setup.waveClass('hand', 'deal')} style={setup.itemStyle('hand', 1, 90)}
        />
      )}

      <SetupStageToast setup={setup} />
      <Moment
        id={begun ? 'start' : 'setup'} theme={THEME} hold={setup.isAnimating || covered || page !== null}
        title={momentTitle} text={momentText}
      />

      {page?.kind === 'help' && (
        <EternalHelpCard
          start={page.target} game={state} onClose={close}
          canWake={mine && pending?.kind === 'revive' ? pending.options : undefined}
          onWake={mine && pending?.kind === 'revive' ? (id) => { if (pending.options.includes(id)) { close(); act({ type: 'revive', eternal: id }); } } : undefined}
        />
      )}
      {page?.kind === 'goal' && <GoalSheet state={state} stage={stageStrip(true)} onClose={close} />}
      {page?.kind === 'task' && (
        <Sheet title="A task" onClose={close}><p className="ed-task-page"><img src={ED_ASSETS.task(page.of.task, page.of.color)} alt="" /> {taskText(state, page.of)}.</p></Sheet>
      )}
      {page?.kind === 'discs' && mine && <DiscSheet state={state} seat={active} onDisc={(slot, at) => act({ type: 'disc', slot, at })} onClose={close} />}
      {page?.kind === 'log' && <LogSheet state={state} me={you} onClose={close} />}
      {page?.kind === 'used' && <PileSheet state={state} onClose={close} />}
      {page?.kind === 'awake' && <Sheet title="Awake Eternals" onClose={close}><AwakeList state={state} seat={seat ?? active} onOpen={(id) => help({ kind: 'eternal', id })} /></Sheet>}
      {page?.kind === 'hearts' && (
        <Sheet title={`${state.hearts} of 3 Hearts`} onClose={close}>
          <p>Everybody shares them. Passing a card to somebody else costs one Heart, and it is your whole turn.</p>
          <p>Keep one for whoever runs out of cards: somebody who starts a turn without a card loses the match for all of you.</p>
          <p>When the middle lane is full for the 4th time, all three Hearts come back.</p>
        </Sheet>
      )}
      {page?.kind === 'river' && (
        <Sheet title="The River" onClose={close}>
          <p>Any card can go in here instead of on a lane. The cards that pay for a Jewel go in here, too.</p>
          <p>It holds five cards. {riverText(state)}</p>
        </Sheet>
      )}
      {page?.kind === 'keys' && <HotkeysGuideModal title="Keys" shortcuts={ETERNAL_HOTKEYS} onClose={close} />}
      {question && (
        <AskFirst title={question.title} yes={question.yes} theme={THEME} onNo={() => setAsked(null)} onYes={() => { setAsked(null); send(question.action); }}>{question.text}</AskFirst>
      )}

      {scene && (
        <EternalScene
          key={scene.id} game={state} event={scene} me={you} peek={peek} onPeek={() => setPeek((on) => !on)} onClose={closeScene}
          onDisable={() => { setCutscenesEnabled(false); closeScene(); }}
        />
      )}
      {cover}
      {over && (looking
        ? <button type="button" className="ed-end-back tc-theme" data-theme={THEME} onClick={() => setLooking(false)}><Crown size={20} aria-hidden="true" /> Final result</button>
        : <EternalResult state={state} me={you} lan={lan} onAgain={onAgain} onChange={online ? undefined : onNewGame} onLook={() => setLooking(true)} />)}
    </div>
  );
}
