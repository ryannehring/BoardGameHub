import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Armchair, BookOpen, Keyboard, ScrollText, Sparkles, UserPlus, X } from 'lucide-react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, TurnLine, useTableTurn } from '../../hub/tableCoach';
import { TableDialog } from '../../hub/TableDialog';
import { NextGame } from '../../hub/tableRoom';
import { holdTaps } from '../../hub/taps';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsTouch, useMediaQuery } from '../../hub/useViewport';
import { takeAiStep } from './ai';
import { DISC_ART, SUB_ART, zoneArt } from './assets';
import { Choices } from './components/Choices';
import { CrewPanel, HirePanel, Tracks } from './components/Crew';
import { GoalsPanel } from './components/Goals';
import { ImpactBoard } from './components/Impact';
import { JournalsPanel } from './components/Journals';
import { OceanMap, ZonePanel, type ZoneMark } from './components/Ocean';
import { Choice, placeOf, type Place, type Question, type TableView } from './components/parts';
import { Players } from './components/Players';
import { TeamResult } from './components/TeamResult';
import { COLUMN_LETTERS, FACTION_META, scenarioFor, zoneFor } from './data';
import { EndeavorHelp, type HelpTarget } from './EndeavorHelpCard';
import { ENDEAVOR_DELUXE_ASSETS } from './endeavorCutoutAssets';
import { activeActor, applyAction, computeAllScores, evaluateCoopGoals, legalColsForDepth, legalColsForZone } from './engine';
import { ENDEAVOR_GUIDE } from './guide';
import { siteOptions, travelPlan } from './options';
import { eventLine, finalRows, newsFor, nowText, rewardsText, roundText, sceneFor, winnersOf } from './tell';
import type { EndeavorState, GameAction, GameEvent, PlacedZone } from './types';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2'], label: 'The ocean, the Impact board' },
  { keys: ['3', '4', '5', '6'], label: 'Your crew, who can be hired, the journals, the goals' },
  { keys: ['Enter'], label: 'Press the button that is marked' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['C'], label: 'Cutscenes on or off' },
  { keys: ['P'], label: 'Look at the board while a pop-up is open' },
  { keys: ['Esc'], label: 'Close' },
  { keys: ['?'], label: 'This list' },
];

/** Each line stays long enough to be read. */
const SETUP_LINE_MS = 1200;
const SETUP_WAVES = [
  { id: 'board', label: 'The ocean is still unknown', delayMs: 0 },
  { id: 'zones', label: 'The first zones and submarines', delayMs: SETUP_LINE_MS },
  { id: 'crew', label: 'Everybody gets a crew', delayMs: 2 * SETUP_LINE_MS },
];

/** For each step of a computer player: long enough for a piece to travel, and for the eye to go with it. */
const COMPUTER_STEP_MS = 1500;
/** Others may still read a pop-up that has been left open on the device that moves the computer. */
const LONGEST_WAIT_MS = 8000;
/** The piece arrives first, and then the pop-up tells about it. It stays as long as the words take, and a look at the picture. */
const SCENE_AFTER_MS = 900;
const PICTURE_MS = 1600;
/** The result of a tap is seen before the table shows where the next choice is made, above all when a piece travels. */
const NEXT_PLACE_MS = 450;
const NEXT_PLACE_AFTER_PIECE_MS = 1700;
const NO_PIECE_MOVES: readonly (GameEvent['kind'] | undefined)[] = ['crew', 'use-journal', 'hire'];
const SEE_RESULT_MS = 2200;
/** The same tap twice */
const TWICE_MS = 350;
const NOTE_MS = 3500;

const TABS: readonly { place: Place; label: string }[] = [
  { place: 'ocean', label: 'Ocean' }, { place: 'crew', label: 'Crew' }, { place: 'hire', label: 'Hire' },
  { place: 'journals', label: 'Journals' }, { place: 'impact', label: 'Impact' }, { place: 'players', label: 'Players' },
];
const DESK = [{ id: 'crew', label: 'Crew' }, { id: 'hire', label: 'Hire' }, { id: 'journals', label: 'Journals' }, { id: 'goals', label: 'Goals' }] as const;
type Desk = (typeof DESK)[number]['id'];

const TIPS: Partial<Record<Place, { id: string; title: string; text: string }>> = {
  hire: { id: 'hire', title: 'How to read a card', text: '“At once” is what you get for hiring. “Can” is what this person does when you put a disc on the card.' },
  crew: { id: 'crew', title: 'One disc, one person', text: 'Whoever has a disc works, and is free again when you take the disc back. That happens at the start of a round.' },
  ocean: { id: 'ocean', title: 'You act where your submarine is', text: 'Tap any zone to see below what it has. Looking changes nothing.' },
  impact: { id: 'impact', title: 'Your mark on the world', text: 'What a space shows, you get at once. The points on it count at the end.' },
};
const PROMOTION_TIP = { id: 'promote', title: 'The card turns over', text: 'Read what each of them becomes. Whoever is working is free again after it.' };

/** Changes with every decision, so that a late tap never answers the next question. */
const questionOf = (state: EndeavorState): string =>
  [state.round, state.phase, activeActor(state), state.turnActivated, state.pending.length, JSON.stringify(state.pending[0] ?? null)].join();

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

/** Several people share a device: whoever has moved keeps the table for a moment, to see what came of it. */
function useHolder(next: number | null): number | null {
  const [holder, setHolder] = useState(next);
  useEffect(() => {
    if (next === null || next === holder) return;
    const timer = window.setTimeout(() => setHolder(next), holder === null ? 0 : SEE_RESULT_MS);
    return () => window.clearTimeout(timer);
  }, [next, holder]);
  return holder;
}

/** A computer player goes on, whatever happens: a move that is refused is left out, and then the turn ends. */
export function computerStep(state: EndeavorState): EndeavorState {
  try {
    return takeAiStep(state);
  } catch {
    const simple: GameAction[] = [{ type: 'skip-action-step' }, { type: 'end-turn' }, { type: 'pass' }, { type: 'reassign-done' }];
    for (const action of simple) {
      try {
        return applyAction(state, action);
      } catch {
        // The next one is simpler.
      }
    }
    return state;
  }
}

interface EndeavorTableProps {
  state: EndeavorState;
  lan: ReturnType<typeof useLanRoom<EndeavorState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const EndeavorTable: React.FC<EndeavorTableProps> = ({ state, lan, onNewGame, onBackHome, onSit }) => {
  const compact = useMediaQuery('(max-width: 999px), (max-height: 500px) and (orientation: landscape)');
  const isTouch = useIsTouch();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('endeavor-deep-sea');
  const tips = useFirstTimeTips('endeavor-deep-sea');
  const { players, zones } = state;
  const events = state.events ?? [];
  const seed = state.seed ?? 0;
  const scenario = scenarioFor(state);
  const playing = state.phase !== 'game-over';
  const team = state.mode !== 'competitive';
  const actor = activeActor(state);

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = players.filter((p) => !p.ai || p.standIn);
  const shared = !online && people.length > 1;
  const holder = useHolder(shared && actor !== null && !players[actor].ai ? actor : null);
  const seat = online ? (lan.controlledPlayerId === null ? null : Number(lan.controlledPlayerId)) : shared ? holder : people[0]?.id ?? null;
  /** "You" is only clear on a device of one's own. */
  const me = shared ? null : seat;
  const mine = actor !== null && actor === seat && !players[actor].ai;
  const nameOf = (p: { id: number; name: string }) => (p.id === me ? 'You' : p.name);
  useTableTurn({ mine, online, name: 'Endeavor: Deep Sea' });
  // The bar has just filled with buttons by itself.
  useLayoutEffect(() => { if (mine) holdTaps(); }, [mine, seat]);

  // ---- What is in sight ----
  const question = questionOf(state);
  const nextPlace = mine ? placeOf(state) : null;
  const [tab, setTab] = useState<Place>(nextPlace ?? 'ocean');
  const [board, setBoard] = useState<'ocean' | 'impact'>(nextPlace === 'impact' ? 'impact' : 'ocean');
  const [desk, setDesk] = useState<Desk>(nextPlace === 'hire' ? 'hire' : 'crew');
  const [viewing, setViewing] = useChoice<number | null>(mine && nextPlace === 'crew' ? question : 'looking', null);
  const go = (place: Place) => {
    setTab(place);
    if (place === 'ocean' || place === 'impact') setBoard(place);
    else if (place !== 'players') setDesk(place);
  };
  const inSight = (place: Place) => (compact ? tab === place : place === board || place === desk);
  const view = useRef<HTMLElement>(null);
  useEffect(() => { view.current?.scrollTo({ top: 0, behavior: 'instant' }); }, [tab]);

  // After an own tap the table shows where the next choice is made. A phone never turns a page by itself.
  const tapped = useRef(false);
  if (!mine) tapped.current = false;
  const elsewhere = nextPlace !== null && !inSight(nextPlace) ? nextPlace : null;
  useEffect(() => {
    if (elsewhere === null || (compact && !tapped.current)) return;
    const timer = window.setTimeout(() => {
      holdTaps();
      go(elsewhere);
    }, NO_PIECE_MOVES.includes(events.at(-1)?.kind) ? NEXT_PLACE_MS : NEXT_PLACE_AFTER_PIECE_MS);
    return () => window.clearTimeout(timer);
  }, [question, mine]);

  // ---- What this player can do on the map ----
  const prompt = mine ? state.pending[0] : undefined;
  const steps = prompt?.kind === 'action-step' ? prompt.remaining : null;
  const options = steps ? siteOptions(state, seat!, steps) : [];
  const plan = steps ? travelPlan(state, seat!, steps) : null;
  const marks: Record<string, ZoneMark> = {};
  for (const { zoneId } of options) marks[zoneId] = { actions: (marks[zoneId]?.actions ?? 0) + 1 };
  const goTo = (zoneId: string, go: string) => { marks[zoneId] = { ...marks[zoneId], go }; };
  for (const boat of plan?.boats ?? []) for (const zoneId of boat.to) goTo(zoneId, 'Sail here');
  if (prompt?.kind === 'pick-launch') for (const z of zones) if (z.depth === 1) goTo(z.zoneId, 'Start here');
  if (prompt?.kind === 'close-zone') for (const zoneId of prompt.options) goTo(zoneId, 'Close it');

  const [looked, setLooked] = useState<string | null>(null);
  const [picked, setPicked] = useChoice<string | null>(question, null);
  const home = players[seat ?? actor ?? 0].vessels[0]?.zoneId;
  const chosen = [
    picked,
    looked !== null && marks[looked]?.actions ? looked : null,
    options[0]?.zoneId,
    prompt?.kind === 'pick-launch' ? (looked !== null && marks[looked]?.go ? looked : Object.keys(marks)[0]) : null,
    looked, home, zones[0]?.zoneId,
  ].find((id) => id && zones.some((z) => z.zoneId === id))!;
  const look = (zoneId: string) => {
    setLooked(zoneId);
    setPicked(zoneId);
  };

  // ---- Moves ----
  const [asked, setAsked] = useChoice<Question | null>(question, null);
  const [square, setSquare] = useChoice<{ col: number; depth: PlacedZone['depth'] } | null>(question, null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(null), NOTE_MS);
    return () => window.clearTimeout(timer);
  }, [note]);
  const lastTap = useRef(-TWICE_MS);
  const act = (action: GameAction) => {
    if (!mine || performance.now() - lastTap.current < TWICE_MS) return;
    lastTap.current = performance.now();
    try {
      applyAction(state, action);
    } catch {
      setNote('That does not work any more. Please choose again.');
      return;
    }
    tapped.current = true;
    setup.skip();
    setViewing(null);
    lan.mutateShared(
      // The turn may be over by the time this arrives: then it must not move for somebody else.
      (now) => (activeActor(now) === seat && !now.players[seat!].ai ? applyAction(now, action) : now),
      (then, now) => questionOf(then) === questionOf(now),
    );
  };
  const onZone = (zoneId: string) => {
    look(zoneId);
    // A finger looks first, and then taps the button in the bar.
    if (isTouch || compact || marks[zoneId]?.actions || !marks[zoneId]?.go) return;
    if (prompt?.kind === 'pick-launch') act({ type: 'choose-launch', zoneId });
    else if (prompt?.kind === 'close-zone') act({ type: 'close-zone', zoneId });
    else {
      const boats = plan?.boats.filter((boat) => boat.to.includes(zoneId)) ?? [];
      if (boats.length === 1) act({ type: 'do-travel', vesselId: boats[0].vesselId, targetZoneId: zoneId, stepIndex: plan!.stepIndex });
    }
  };
  /** The zones that may lie on a free square now */
  const fitting = (col: number, depth: PlacedZone['depth']): string[] => {
    if (prompt?.kind === 'discover-place') {
      return prompt.drawnIds.filter((id) => zoneFor(state, id).depth === depth && legalColsForZone(state, id, prompt.ignoreAbove).includes(col));
    }
    if (prompt?.kind !== 'move-zone' || zoneFor(state, prompt.zoneId).depth !== depth) return [];
    return legalColsForDepth(state, depth).includes(col) ? [prompt.zoneId] : [];
  };
  const place = (zoneId: string, col: number) => act(prompt?.kind === 'move-zone' ? { type: 'move-zone', col } : { type: 'discover-place', zoneId, col });

  // ---- Laying out the table, and the big moments ----
  const fresh = state.round === 1
    && (state.events && state.events.length > 0
      ? state.events.every((e) => e.kind === 'start' || e.kind === 'round' || e.kind === 'bonus')
      : state.phase === 'recruit' && state.prepDone.length === 0 && state.pending.every((p) => p.kind === 'pick-launch'));
  const setup = useSetupChoreography({ matchKey: String(seed), waves: SETUP_WAVES, enabled: fresh, settleDurationMs: SETUP_LINE_MS });
  const [begun, setBegun] = useMatchMemory('endeavor-deep-sea.begun', seed, !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);

  // ---- Pop-ups: what somebody has found, and the cards for the team. A page that was just opened starts with the next one. ----
  const [seen, setSeen] = useMatchMemory('endeavor-deep-sea.seen', seed, fresh ? 0 : events.at(-1)?.id ?? 0);
  const isTeamCard = (e: GameEvent) => e.kind === 'bonus' || e.kind === 'setback';
  const unseen = events.filter((e) => e.id > seen && (isTeamCard(e) || !prompt) && sceneFor(state, e, me));
  const due = unseen.find(isTeamCard) ?? unseen.at(-1);
  const [ready, setReady] = useState(0);
  const mayShow = Boolean(due) && playing && cutscenesEnabled && !setup.isAnimating;
  useEffect(() => {
    if (!mayShow) return;
    const timer = window.setTimeout(() => setReady(due!.id), SCENE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [mayShow, due?.id]);
  const scene = mayShow && due!.id === ready ? sceneFor(state, due!, me) : null;
  const [peeking, setPeeking] = useState(false);
  const closeScene = () => {
    setPeeking(false);
    setSeen(scene && isTeamCard(due!) ? due!.id : events.at(-1)?.id ?? 0);
  };
  // Whoever has to answer goes on, and does not get the old news afterwards.
  useEffect(() => {
    if (!cutscenesEnabled || (prompt && !unseen.some(isTeamCard))) setSeen(events.at(-1)?.id ?? 0);
  }, [question, cutscenesEnabled]);

  const [help, setHelp] = useState<HelpTarget | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const covered = Boolean((scene && !peeking) || help || logOpen || keysOpen || asked || square);

  const last = state.round === state.maxRounds;
  const roundCard = events.find((e) => isTeamCard(e) && e.round === state.round);
  const moment = roundText(state, me);

  // ---- Computer players, and whoever is away. One device moves them. ----
  const { mutateShared, runsComputers } = lan;
  const computerMoves = playing && actor !== null && players[actor].ai && runsComputers && !setup.isAnimating;
  const waits = covered || unseen.length > 0 && cutscenesEnabled;
  useEffect(() => {
    if (!computerMoves || (waits && !online)) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => {
        const mover = activeActor(now);
        return mover !== null && now.players[mover].ai ? computerStep(now) : now;
      }, undefined, true);
    }, waits ? LONGEST_WAIT_MS : COMPUTER_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, waits, online, mutateShared]);

  // ---- The end ----
  const [counted, setCounted] = useMatchMemory('endeavor-deep-sea.counted', seed, false);

  // ---- Keyboard ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and dialogs of the hub have their own keys.
      if (scene || keysOpen || document.querySelector('dialog[open]') || (!playing && !counted)) return;
      const key = e.key.toLowerCase();
      if (key === '?') setKeysOpen(true);
      else if (key === 'g') setHelp({ kind: 'rules' });
      else if (key === 'l') setLogOpen(true);
      else if (key === 'c') toggleCutscenes();
      else if (key === 'escape') setViewing(null);
      else if (key === '1') go('ocean');
      else if (key === '2') go('impact');
      else if (key === '3') go('crew');
      else if (key === '4') go('hire');
      else if (key === '5') go('journals');
      else if (key === '6') { setDesk('goals'); setTab('impact'); }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // ---- The parts of the table ----
  const table: TableView = { state, seat, me, mine, compact, act, ask: setAsked, inspect: setHelp };
  const hold = covered || setup.isAnimating;
  const own = players[seat ?? actor ?? 0];
  const owner = players[viewing ?? own.id];
  const chosenZone = zones.find((z) => z.zoneId === chosen);
  const newest = events.filter((e) => e.kind === 'discover').at(-1);
  const scores = computeAllScores(state);
  const goalsMet = team ? evaluateCoopGoals(state).achieved : 0;

  const tipFor = (at: Place) => {
    const tip = !mine || nextPlace !== at || setup.isAnimating ? null : prompt?.kind === 'promote' ? PROMOTION_TIP : prompt && at === 'crew' ? null : TIPS[at];
    return tip && <div className="tc-theme" data-theme="maritime"><CoachTip tips={tips} id={tip.id} title={tip.title}>{tip.text}</CoachTip></div>;
  };
  const ocean = (
    <>
      <OceanMap
        view={table} chosen={chosen} marks={marks} newest={newest?.round === state.round ? newest.zone! : null} hold={hold} setup={setup} onZone={onZone}
        squareNames={(col, depth) => fitting(col, depth).map((id) => zoneFor(state, id).name)}
        onSquare={(col, depth) => {
          const fits = fitting(col, depth);
          if (fits.length === 1 && !isTouch) place(fits[0], col);
          else setSquare({ col, depth });
        }}
      />
      {!compact && tipFor('ocean')}
      {chosenZone && <ZonePanel view={table} placed={chosenZone} />}
    </>
  );
  const crew = (
    <>
      {tipFor('crew')}
      {owner !== own && (
        <p className="eds-lead">The crew of {owner.name}. <button type="button" className="eds-btn" onClick={() => setViewing(null)}>Back to {own.id === me ? 'your crew' : own.name}</button></p>
      )}
      <CrewPanel view={table} owner={owner} />
      <h3>{owner.id === me ? 'Your tracks' : `Tracks of ${owner.name}`}</h3>
      <Tracks owner={owner} isMe={owner.id === me} />
    </>
  );
  const panel: Record<Place, React.ReactNode> = {
    ocean,
    crew,
    hire: <>{tipFor('hire')}<HirePanel view={table} /></>,
    journals: <JournalsPanel view={table} />,
    impact: <>{tipFor('impact')}<ImpactBoard view={table} hold={hold} />{compact && <GoalsPanel view={table} />}</>,
    players: <Players view={table} viewed={null} onView={(id) => { setViewing(id === own.id ? null : id); go('crew'); }} />,
  };

  const menu = (
    <GameMenu
      theme="maritime" seed={seed} guide={ENDEAVOR_GUIDE} playing={playing} onRules={() => setHelp({ kind: 'rules' })}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        ...(onSit && playing ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rules', label: compact ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => setHelp({ kind: 'rules' }) },
        { id: 'log', label: compact ? 'What happened so far' : 'What happened so far (L)', icon: <ScrollText size={15} />, onClick: () => setLogOpen(true) },
        ...(isTouch ? [] : [{ id: 'hotkeys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setKeysOpen(true) }]),
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );
  const news = playing ? newsFor(state, seat, me) : undefined;
  const bar = (
    <section className="eds-bar" aria-label="What to do now">
      <TurnLine theme="maritime" mine={mine} last={lan.error ?? note ?? (seat === null ? news?.slice(0, 1) : news)}>{nowText(state, seat, shared)}</TurnLine>
      <div className="eds-choices">
        {onSit && playing && (
          <div className="eds-elsewhere">
            <button type="button" className="eds-btn is-bright" onClick={onSit}><Armchair size={18} aria-hidden="true" /> Take a seat</button>
            {compact && news && news.length > 1 && <button type="button" className="eds-btn" onClick={() => setLogOpen(true)}><ScrollText size={18} aria-hidden="true" /> What happened</button>}
          </div>
        )}
        <Choices view={table} zoneId={chosen} onZone={look} elsewhere={elsewhere} onGo={go} />
      </div>
    </section>
  );
  const goalsPill = <li><b>{goalsMet}/{state.coopDifficulty}</b> Goals</li>;
  const numbers = (
    <ul className="eds-pills" aria-label={seat === null ? 'Round, and how everybody is doing' : `Round, and what ${me === null ? own.name : 'you'} ${me === null ? 'has' : 'have'}`}>
      <li><b>{state.round}/{state.maxRounds}</b> Round</li>
      {seat === null ? team ? goalsPill : players.map((p) => <li key={p.id}><b>{scores[p.id].total}</b> <span>{p.name}</span></li>) : (
        <>
          <li data-glide-spot={`supply-${own.id}`}><b>{own.stagingDiscs}</b> {own.stagingDiscs === 1 ? 'Disc' : 'Discs'}</li>
          <li><b>{own.research}</b> Research</li>
          {team ? goalsPill : <li><b>{scores[own.id].total}</b> {scores[own.id].total === 1 ? 'Point' : 'Points'}</li>}
        </>
      )}
    </ul>
  );
  const wanted = (at: Place) => at === elsewhere || undefined;

  return (
    <div className={`eds-root ${compact ? 'is-compact' : ''} ${playing ? '' : 'is-over'}`} style={{ '--sea': `url(${ENDEAVOR_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}>
      <AwayNote
        lan={lan} seats={players.map((p) => ({ id: String(p.id), name: p.name, standIn: p.standIn }))} waitingFor={actor !== null && actor !== seat ? String(actor) : null}
        onStandIn={(id, on) => mutateShared((now) => applyAction(now, { type: 'stand-in', seat: Number(id), on }), () => true, true)}
      />
      {compact ? (
        <>
          <header className="eds-top">{numbers}{menu}</header>
          <nav className="eds-tabs" aria-label="Parts of the table">
            {TABS.map(({ place: at, label }) => (
              <button key={at} type="button" aria-pressed={tab === at} data-wanted={wanted(at)} onClick={() => { setViewing(null); go(at); }}>{label}</button>
            ))}
          </nav>
          <main ref={view} className={`eds-view is-${tab} ${tab === 'ocean' ? '' : setup.waveClass('crew')}`}>{panel[tab]}</main>
          {bar}
        </>
      ) : (
        <>
          <header className="eds-top">
            <p className="eds-title"><strong>Endeavor: Deep Sea</strong> {scenario.name}</p>
            <span className="eds-round">Round {state.round} of {state.maxRounds}</span>
            <button type="button" className="eds-btn" onClick={() => setLogOpen(true)}><ScrollText size={17} aria-hidden="true" /> What happened</button>
            {menu}
          </header>
          <Players view={table} viewed={viewing} onView={(id) => { setViewing(id === own.id ? null : id); setDesk('crew'); }} className={setup.waveClass('crew')} />
          <main className="eds-board">
            <nav className="eds-tabs" aria-label="Boards">
              <button type="button" aria-pressed={board === 'ocean'} data-wanted={wanted('ocean')} onClick={() => setBoard('ocean')}>Ocean</button>
              <button type="button" aria-pressed={board === 'impact'} data-wanted={wanted('impact')} onClick={() => setBoard('impact')}>Impact board</button>
            </nav>
            <div className={`eds-view is-${board}`}>{panel[board]}</div>
          </main>
          <aside className="eds-desk">
            {bar}
            <nav className="eds-tabs" aria-label="Cards and goals">
              {DESK.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={desk === id} data-wanted={id !== 'goals' ? wanted(id) : undefined} onClick={() => { setViewing(null); setDesk(id); }}>{label}</button>
              ))}
            </nav>
            <div className={`eds-view ${setup.waveClass('crew')}`}>{desk === 'goals' ? <GoalsPanel view={table} /> : panel[desk]}</div>
          </aside>
        </>
      )}

      <SetupStageToast setup={setup} />
      <Moment
        id={begun ? `round-${state.round}` : 'setup'} theme="maritime" hold={setup.isAnimating || covered || !playing} title={moment.title}
        text={[moment.text, !cutscenesEnabled && roundCard ? eventLine(state, roundCard, me) : ''].filter(Boolean).join(' ')}
      />

      {square && (
        <TableDialog label={`Which zone lies at ${COLUMN_LETTERS[square.col]}${square.depth}?`} onDismiss={() => setSquare(null)} maxWidth={440} className="bgh-dialog tc-dialog tc-theme eds-ask">
          <h2>At {COLUMN_LETTERS[square.col]}{square.depth}</h2>
          {fitting(square.col, square.depth).map((id) => (
            <Choice key={id} bright image={zoneArt(id)} title={`Place ${zoneFor(state, id).name}`} note={rewardsText(zoneFor(state, id).discoveryBonus) || undefined} onClick={() => place(id, square.col)} />
          ))}
          <footer><button type="button" onClick={() => setSquare(null)}>Go back</button></footer>
        </TableDialog>
      )}
      {asked && (
        <AskFirst title={asked.title} yes={asked.yes} no={asked.no} theme="maritime" onNo={() => setAsked(null)} onYes={() => { setAsked(null); act(asked.action); }}>{asked.text}</AskFirst>
      )}
      {logOpen && (
        <div className="tc-theme" data-theme="maritime">
          <TableDialog label="What happened so far" onDismiss={() => setLogOpen(false)} maxWidth={620} className="bgh-dialog tc-dialog">
            <header>
              <h2>What happened so far</h2>
              <button type="button" className="tc-close" onClick={() => setLogOpen(false)} aria-label="Close: What happened so far"><X size={22} /></button>
            </header>
            <ol className="tc-news eds-log">
              {events.length === 0 && state.log.map((line, i) => <li key={i}>{line}</li>)}
              {[...events].reverse().map((e, i, all) => (
                <React.Fragment key={e.id}>
                  {all[i - 1]?.round !== e.round && <li className="eds-log-round">Round {e.round}</li>}
                  <li>{e.seat != null && <i style={{ background: FACTION_META[players[e.seat].faction].color }} />}{eventLine(state, e, me)}</li>
                </React.Fragment>
              ))}
            </ol>
          </TableDialog>
        </div>
      )}
      {help && <EndeavorHelp target={help} state={state} onClose={() => setHelp(null)} onTarget={setHelp} />}
      {keysOpen && <HotkeysGuideModal title="Keys" shortcuts={HOTKEYS} onClose={() => setKeysOpen(false)} />}

      {scene && (
        <CombatCutsceneModal
          className="eds-scene" kicker={scene.kicker} title={scene.title} subtitle={scene.text} accentColor="#53d3e8"
          autoCloseMs={PICTURE_MS + readingMs(`${scene.title} ${scene.text}`)} peekBoard={peeking} onTogglePeek={() => setPeeking((v) => !v)} onClose={closeScene}
          onDisableCutscenes={() => { setCutscenesEnabled(false); closeScene(); }}
        >
          <div className="eds-scene-art" style={{ '--team': scene.seat === null ? '#53d3e8' : FACTION_META[players[scene.seat].faction].color } as React.CSSProperties}>
            <img src={scene.image} alt={scene.imageName} />
            {scene.seat !== null && <img className="eds-scene-who" src={SUB_ART[players[scene.seat].faction]} alt={nameOf(players[scene.seat])} />}
          </div>
        </CombatCutsceneModal>
      )}

      {!playing && (
        <div onClick={() => { if (!counted) setCounted(true); }}>
          {state.coopResult ? (
            <TeamResult state={state} next={<NextGame lan={lan} seats={players.map((p) => ({ id: String(p.id), name: p.name }))} onLocal={onNewGame} theme="maritime" />} />
          ) : (
            <FinalCount
              match={seed} theme="maritime" meId={me === null ? null : String(me)} rows={finalRows(state)}
              players={players.map((p) => ({ id: String(p.id), name: p.name, color: FACTION_META[p.faction].color, image: DISC_ART[p.faction] }))}
              winners={winnersOf(state, me).seats.map(String)} reason={winnersOf(state, me).reason}
              next={<NextGame lan={lan} seats={players.map((p) => ({ id: String(p.id), name: p.name }))} onLocal={onNewGame} theme="maritime" />}
            />
          )}
        </div>
      )}
    </div>
  );
};
