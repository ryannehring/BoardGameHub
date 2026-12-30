import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Keyboard, ListTree, ScrollText, Sparkles } from 'lucide-react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { FinalCount, type CountRow } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { useKeptMatch } from '../../hub/keptMatch';
import { CoachTip, savedPlayerName, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { resolveGameSeed } from '../../hub/random';
import { AskFirst, AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { atTheDoor, NextGame } from '../../hub/tableRoom';
import { holdTaps } from '../../hub/taps';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { PHONE_QUERY, useMediaQuery } from '../../hub/useViewport';
import { listNames, youFirst } from '../../hub/words';
import { playComputer } from './ai';
import { EV_ASSETS } from './assets';
import { BASIC_EVENTS, EVERDELL_CARD_MAP, FOREST_LOC_MAP, SPECIAL_EVENT_MAP } from './data';
import { applyEverdellAction, cardsAt, createEverdellGame, isRedPlace, nameOf } from './engine';
import { isKnownChoice } from './choices';
import { EverdellBoard } from './EverdellBoard';
import { ChoiceWindow } from './EverdellChoice';
import { EverdellPhone, Players } from './EverdellPhone';
import { EverdellRoom, EverdellSetup } from './EverdellSetup';
import { CardSheet, LogButton, LogSheet, PlaceSheet, RulesSheet, type Target } from './EverdellSheets';
import { cityCount, CityGrid, handCount, HandGrid, MyThings, type ViewProps } from './EverdellTable';
import { EVERDELL_GUIDE } from './guide';
import { WorkerShape } from './pieces';
import { actorOf, NEXT, newsMoves, playableCards, stillPossible, tell, tooManyCards, turnLine, whyNotThere, withNames } from './telling';
import type { EverdellAction, EverdellPlayer, EverdellScoreBreakdown, EverdellState, PlaceRef } from './types';
import './everdell.css';

const EV_HOTKEYS: HotkeySpec[] = [
  { keys: ['1–8'], label: 'Look at a card in your hand' },
  { keys: ['Enter'], label: 'Play the card you look at' },
  { keys: ['S'], label: 'Start your next season' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['L'], label: 'Moves so far' },
  { keys: ['P'], label: 'Look at the board during a scene or a choice' },
  { keys: ['Esc'], label: 'Close what is open' },
  { keys: ['?'], label: 'These hotkeys' },
];

/** Each line stays long enough to be read. */
const SETUP_LINE_MS = 1200;
const EV_SETUP_WAVES = [
  { id: 'board', label: 'The valley is laid out', delayMs: 0 },
  { id: 'meadow', label: 'Eight cards lie open in the Meadow', delayMs: SETUP_LINE_MS },
  { id: 'hand', label: 'Everybody gets cards and 2 workers', delayMs: 2 * SETUP_LINE_MS },
];

/** Long enough to read what a computer player has done, before the next one goes on. */
const STEP_MS = [1700, 3600] as const;
/** The computer players do not wait forever for somebody who leaves a scene open. */
const SCENE_MS = 9000;
/** Whose season it is, and what it brings: nobody should have to hurry with that. */
const READ_SCENE_MS = 3800;
/** The second half of a double tap would do the same thing again. */
const TWICE_MS = 500;

const PHONE_LAYOUT = `${PHONE_QUERY}, (max-width: 900px) and (orientation: portrait)`;

/** Somebody else has joined or left meanwhile, but the table still waits for the same thing. */
const sameMoment = (then: EverdellState, now: EverdellState): boolean => {
  const waitsFor = (s: EverdellState) => JSON.stringify([s.turn, s.activePlayerIndex, s.pending, actorOf(s)?.isAi]);
  return waitsFor(then) === waitsFor(now);
};

type Question = { kind: 'finish'; left: string } | { kind: 'summer'; warning: string } | { kind: 'place'; place: PlaceRef; warning: string };

const FINAL_ROWS: { label: string; note: string; image?: string; of: (s: EverdellScoreBreakdown) => number }[] = [
  { label: 'Cards in the city', note: 'The points printed on them', of: (s) => s.cardsBase },
  { label: 'Point coins', note: 'Collected during the year', image: EV_ASSETS.tokens.vp, of: (s) => s.vpTokens },
  { label: 'Purple cards', note: 'Their extra points at the end', of: (s) => s.prosperity },
  { label: 'Journeys', note: 'Workers sent off in autumn', of: (s) => s.journey },
  { label: 'Basic events', note: '3 points for each', of: (s) => s.basicEvents },
  { label: 'Special events', note: 'Each has its own points', of: (s) => s.specialEvents },
];

export const EverdellApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const isPhone = useMediaQuery(PHONE_LAYOUT);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('everdell');
  const [seedText, setSeedText] = useState('');
  const [name, setName] = useState(savedPlayerName);
  const [rawState, setGameState] = useState<EverdellState | null>(null);
  const state = rawState && rawState.pending && !isKnownChoice(rawState.pending) ? { ...rawState, pending: null } : rawState;
  const [last, setLast] = useState<EverdellPlayer[] | null>(null);

  const lan = useLanRoom<EverdellState>({
    gameType: 'everdell',
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGameState,
    onStateSync: (synced) => setGameState(synced && synced.pending && !isKnownChoice(synced.pending) ? { ...synced, pending: null } : synced),
    coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeedText);
  const isLan = Boolean(lan.roomId);
  const playing = state?.phase === 'playing';
  const kept = useKeptMatch('everdell', isLan ? null : state, { over: !playing, goOn: setGameState, theme: 'forest' });

  // ── Who sits here ──
  const [watching, setWatching] = useState(false);
  const people = state?.players.filter((p) => !p.isAi || p.standIn) ?? [];
  const shared = !isLan && people.length > 1;
  const actor = state && actorOf(state);
  const handOver = useHandOver(actor && !actor.isAi ? actor : null, shared, 'forest', state?.seed ?? 0);
  const seat = isLan ? lan.controlledPlayerId : shared ? handOver.holder : people[0]?.id;
  const me = state?.players.find((p) => p.id === seat) ?? null;
  /** This device has to decide something. */
  const asked = Boolean(actor && actor === me && !actor.isAi);
  useTableTurn({ mine: asked, online: isLan && Boolean(state), name: 'Everdell' });
  // The turn comes by itself. A tap that was only to look at a place must not send a worker there.
  useLayoutEffect(() => { if (asked) holdTaps(); }, [asked]);

  // ── What is open ──
  const [target, setTarget] = useState<Target | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [viewId, setViewId] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tips = useFirstTimeTips('everdell');

  const setupKey = state ? `${state.seed}-${state.players.length}` : null;
  const [setupDone, setSetupDone] = useMatchMemory('bgh.everdell.setup', setupKey ?? 0, false);
  const setupAnim = useSetupChoreography({
    matchKey: setupKey,
    waves: EV_SETUP_WAVES,
    enabled: Boolean(playing && state?.turn === 1 && state.log.length <= 1 && !setupDone),
    settleDurationMs: SETUP_LINE_MS,
  });
  const wasSettingUp = useRef(false);
  useEffect(() => {
    if (setupAnim.isAnimating) wasSettingUp.current = true;
    else if (wasSettingUp.current) {
      wasSettingUp.current = false;
      setSetupDone(true);
    }
  }, [setupAnim.isAnimating]);

  // ── Scenes: a page that is loaded again does not show the old ones ──
  const event = state?.lastEvent ?? null;
  const [seenId, setSeenId] = useMatchMemory('bgh.everdell.seen', state?.seed ?? 0, event?.id ?? 0);
  const matchHasNoEvent = Boolean(state && !event && seenId > 0);
  useEffect(() => { if (matchHasNoEvent) setSeenId(0); }, [matchHasNoEvent]);
  const scene = event && event.id > seenId && event.kind !== 'game-over' && cutscenesEnabled ? event : null;
  const closeScene = () => { setPeeking(false); if (event) setSeenId(event.id); };

  // ── Moves ──
  const movedAt = useRef(0);
  const { mutateShared } = lan;
  const act = (action: EverdellAction) => {
    if (!state || performance.now() - movedAt.current < TWICE_MS) return;
    movedAt.current = performance.now();
    setError(null);
    setTarget(null);
    setQuestion(null);
    try {
      applyEverdellAction(state, action);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That is not possible.');
      return;
    }
    // The seat may be the computer's by the time this arrives, or it may still wait for exactly this.
    mutateShared((now) => (sameMoment(state, now) ? applyEverdellAction(now, action) : now), sameMoment);
    if (action.type === 'place') tips.gotIt(action.place.zone === 'city' ? 'red' : 'worker');
    if (action.type === 'play-card') tips.gotIt('card');
    if (action.type === 'prepare-season') tips.gotIt('season');
  };

  /** One device moves the computer players: the host's, or another one while the host is gone. */
  const computerMoves = Boolean(playing && actor?.isAi && lan.runsComputers && !setupAnim.isAnimating);
  const lastText = state?.log.at(-1)?.text ?? '';
  const stepMs = scene ? SCENE_MS : Math.min(STEP_MS[1], Math.max(STEP_MS[0], readingMs(lastText)));
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => mutateShared((now) => (actorOf(now)?.isAi ? playComputer(now) : now), undefined, true), stepMs);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, stepMs, mutateShared]);

  // ── What a tap does ──
  const mine = asked && !state?.pending;
  const send = (place: PlaceRef) => {
    if (!state || !me) return;
    const warning = tooManyCards(me, cardsAt(state, place));
    if (warning) {
      setTarget(null);
      setQuestion({ kind: 'place', place, warning });
    } else act({ type: 'place', place });
  };
  /** A place that takes a worker at once says so in its picture. What costs more is explained first. */
  const tapPlace = (place: PlaceRef) => {
    if (!state) return;
    const plain = place.zone === 'basic' || place.zone === 'forest' || BASIC_EVENTS.some((e) => e.id === (place.zone === 'event' && place.id));
    if (plain && !whyNotThere(state, me, mine, place)) send(place);
    else setTarget({ kind: 'place', place });
  };
  const next = me && NEXT[me.season];
  const goOn = () => {
    if (!state || !me) return;
    if (!next) {
      const left = stillPossible(state, me);
      return left ? setQuestion({ kind: 'finish', left }) : act({ type: 'prepare-season' });
    }
    const warning = next.name === 'summer' ? tooManyCards(me, 2) : null;
    if (warning) setQuestion({ kind: 'summer', warning });
    else act({ type: 'prepare-season' });
  };
  const canGoOn = Boolean(mine && me && (me.season === 'autumn' || (next && me.availableWorkers === 0)));

  // ── Hotkeys ──
  const onKey = (e: KeyboardEvent) => {
    if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey || !state || scene || document.querySelector('dialog[open]')) return;
    const key = e.key.toLowerCase();
    if (key === '?') setHotkeysOpen((on) => !on);
    else if (key === 'escape') setHotkeysOpen(false);
    else if (key === 'g') setRulesOpen(true);
    else if (key === 'l') setLogOpen(true);
    else if (key === 's' && canGoOn) goOn();
    else if (/^[1-8]$/.test(key) && me?.hand[Number(key) - 1]) setTarget({ kind: 'card', defId: me.hand[Number(key) - 1], source: 'hand', index: Number(key) - 1 });
  };
  const latestKey = useRef(onKey);
  latestKey.current = onKey;
  useEffect(() => {
    const listen = (e: KeyboardEvent) => latestKey.current(e);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const rules = rulesOpen && <RulesSheet onClose={() => setRulesOpen(false)} onOpenCard={(defId) => setTarget({ kind: 'card', defId })} />;

  // ── On the way into a room, and the first page ──
  if (atTheDoor(lan, Boolean(state), watching)) {
    return (
      <>
        <EverdellRoom
          lan={lan} initialCode={initialRoomCode} state={state} seedText={seedText} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
          onTakeOver={(playerId, newName) => mutateShared((now) => applyEverdellAction(now, { type: 'take-over', playerId, name: newName }), () => true)}
        />
        {rules}
      </>
    );
  }
  if (!state) {
    return (
      <>
        <EverdellSetup
          lan={lan} kept={kept} last={last} name={name} onName={setName} seedText={seedText} onSeedText={setSeedText} onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
          onStart={(seats) => setGameState(createEverdellGame(seats, resolveGameSeed(seedText)))}
        />
        {rules}
      </>
    );
  }

  // ── The table ──
  const shown = state.players.find((p) => p.id === viewId) ?? me ?? actor ?? state.players[0];
  const view: ViewProps = { state, me, mine, hold: Boolean((scene && !peeking) || setupAnim.isAnimating || handOver.cover), onOpen: setTarget };
  const recent = newsMoves(state, me?.id ?? null);
  const news = recent.map((e) => tell(state, e, me?.id ?? null));
  const about = playing ? recent[0]?.about : undefined;
  const picture = about && (EVERDELL_CARD_MAP[about] ?? FOREST_LOC_MAP[about] ?? SPECIAL_EVENT_MAP[about] ?? BASIC_EVENTS.find((ev) => ev.id === about))?.image;
  const lookAt = (id: string) => {
    if (EVERDELL_CARD_MAP[id]) setTarget({ kind: 'card', defId: id });
    else setTarget({ kind: 'place', place: { zone: FOREST_LOC_MAP[id] ? 'forest' : 'event', id } });
  };
  const newGame = () => {
    setLast(state.players);
    setGameState(null);
  };
  const nothingElse = Boolean(me && !me.availableWorkers && !playableCards(state, me).length);

  const line = (
    <div className="ev-line">
      <div className="tc-theme" data-theme="forest" data-mine={asked || undefined}>
        <TurnLine theme="forest" mine={asked} last={me ? news : news[0]}>{turnLine(state, me)}</TurnLine>
        {!me && news.length > 1 && (
          <button type="button" className="ev-recent" aria-label={`See ${news.length} recent moves`} onClick={() => setLogOpen(true)}>
            <ListTree size={20} aria-hidden="true" />{news.length}
          </button>
        )}
        {picture && <button type="button" className="ev-about" aria-label={`Look at ${nameOf(about!)}`} onClick={() => lookAt(about!)}><img src={picture} alt="" /></button>}
      </div>
      {canGoOn && (
        <button type="button" className="ev-go" data-quiet={!nothingElse || undefined} onClick={goOn}>
          {next ? <><b>Start {next.name}</b><small>{next.brings}</small></> : <b>I’m finished</b>}
        </button>
      )}
      <AwayNote lan={lan} seats={state.players} waitingFor={actor?.id ?? null} onStandIn={(playerId, on) => mutateShared((now) => applyEverdellAction(now, { type: 'stand-in', playerId, on }), () => true, true)} />
      {(error ?? lan.error) && <p className="ev-error" role="alert">{error ?? lan.error}</p>}
      <SetupStageToast setup={setupAnim} />
    </div>
  );

  const hasRed = Boolean(me?.city.some((c) => isRedPlace(c.defId)));
  const tip = mine && me && !scene && !setupAnim.isAnimating && (
    tips.isNew('worker') && me.availableWorkers > 0 ? (
      <CoachTip tips={tips} id="worker" title="Start with a worker">{isPhone ? 'Tap' : 'Click'} a glowing place, and one of your animals goes there. It brings what the place shows, and with that you pay for cards.</CoachTip>
    ) : tips.isNew('card') && playableCards(state, me).length > 0 ? (
      <CoachTip tips={tips} id="card" title="You can play a card">{isPhone ? 'The green dots show where. Cards that glow are possible now: tap' : 'Cards that glow are possible now. Click'} one to read what it does and what it costs.</CoachTip>
    ) : tips.isNew('season') && me.availableWorkers === 0 && next ? (
      <CoachTip tips={tips} id="season" title={`When do you start ${next.name}?`}>First play the cards that you can pay for. When nothing else is possible, start {next.name}: your animals come home, and more join them.</CoachTip>
    ) : tips.isNew('red') && hasRed && me.availableWorkers > 0 ? (
      <CoachTip tips={tips} id="red" title="Your red card is a place, too">{isPhone ? 'Tap' : 'Click'} it in your city to send a worker there.</CoachTip>
    ) : tips.isNew('hand') && me.hand.length >= 7 ? (
      <CoachTip tips={tips} id="hand" title="Your hand is nearly full">You can hold 8 cards, and draw no more than that. Play some, or go to the Haven: it takes cards and gives resources.</CoachTip>
    ) : null
  );

  const menu = (
    <GameMenu
      theme="forest" seed={state.seed} playing={playing} guide={EVERDELL_GUIDE} onRules={() => setRulesOpen(true)}
      lan={isLan ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        { id: 'log', label: 'Moves so far', icon: <ScrollText size={15} />, onClick: () => setLogOpen(true) },
        { id: 'rules', label: 'All the rules', icon: <BookOpen size={15} />, onClick: () => setRulesOpen(true) },
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        ...(isPhone ? [] : [{ id: 'hotkeys', label: 'Hotkeys (?)', icon: <Keyboard size={15} />, onClick: () => setHotkeysOpen(true) }]),
      ]}
      onNewGame={isLan ? undefined : newGame} onBackHome={onBackHome}
    />
  );

  // ── Moments ──
  const done = state.players.filter((p) => p.season === 'finished');
  const lastDone = [...state.log].reverse().find((e) => e.text.startsWith('finished the year'))?.playerId;
  const still = youFirst(state.players.filter((p) => p.season !== 'finished').map((p) => (p === me ? 'You' : p.name)));
  const lastDoneName = state.players.find((p) => p.id === lastDone)?.name ?? '';
  const eventPlayer = state.players.find((p) => p.id === scene?.playerId);
  const sceneWho = eventPlayer ? (eventPlayer === me ? 'You' : eventPlayer.name) : '';
  const sceneTitle = !scene ? '' : scene.kind === 'season' ? `${sceneWho} ${sceneWho === 'You' ? 'start' : 'starts'} ${scene.title.toLowerCase()}` : `${sceneWho} reached “${scene.title}”`;

  // ── The end ──
  const { scores } = state;
  const rows: CountRow[] | null = !playing && scores ? FINAL_ROWS.map(({ of, ...row }) => ({ ...row, points: Object.fromEntries(scores.map((s) => [s.playerId, of(s)])) })) : null;
  const best = Math.max(...(scores ?? []).map((s) => s.total));
  const tied = (scores ?? []).filter((s) => s.total === best);
  const events = tied.find((s) => state.winners.includes(s.playerId))?.eventsCount;
  const closest = tied.filter((s) => s.eventsCount === events);
  const versus = (numbers: number[]) => numbers.sort((a, b) => b - a).join(' to ');
  const reason = tied.length <= state.winners.length ? undefined
    : closest.length > state.winners.length ? `A tie! More resources that are left decide it: ${versus(closest.map((s) => s.leftoverResources))}`
      : `A tie! More events decide it: ${versus(tied.map((s) => s.eventsCount))}`;

  return (
    <div className="ev-shell" style={{ backgroundImage: `linear-gradient(180deg, rgba(12,20,12,0.48), rgba(10,16,10,0.72)), url(${EV_ASSETS.tabletop})` }}>
      {isPhone ? (
        <EverdellPhone {...view} menu={menu} line={line} tip={tip && <div className="tc-theme ev-tip" data-theme="forest">{tip}</div>} shown={shown.id} onShow={setViewId} onPlace={tapPlace} />
      ) : (
        <div className="ev-desktop">
          <header className="ev-topbar">
            <strong>Everdell</strong>
            <Players state={state} me={me} shown={shown.id} onShow={setViewId} />
            <LogButton onClick={() => setLogOpen(true)} />
            {menu}
          </header>
          {line}
          <div className="ev-workspace">
            <main className={setupAnim.waveClass('board')}><EverdellBoard {...view} meadowClass={setupAnim.waveClass('meadow')} onPlace={tapPlace} /></main>
            <aside className={setupAnim.waveClass('hand')}>
              {me ? <MyThings state={state} me={me} /> : <strong className="ev-watching">{playing ? 'You are watching' : 'The year is over'}</strong>}
              {tip && <div className="tc-theme ev-tip" data-theme="forest">{tip}</div>}
              <section className="ev-panel">
                <h3>{shown === me ? 'Your city' : `The city of ${shown.name}`} <small>{cityCount(shown)}</small>{me && shown !== me && <button type="button" onClick={() => setViewId(null)}>Back to your city</button>}</h3>
                <CityGrid {...view} owner={shown} />
              </section>
              {me && (
                <section className="ev-panel is-hand">
                  <h3>Your hand <small>{handCount(me)}</small></h3>
                  <HandGrid {...view} me={me} />
                </section>
              )}
            </aside>
          </div>
        </div>
      )}

      <Moment
        id={`${state.seed}-${playing ? done.length : 'over'}`} theme="forest" hold={Boolean(scene) || !playing}
        title={lastDone === me?.id ? 'You have finished the year' : `${lastDoneName} has finished the year`}
        text={`${still.length === 1 ? `Only ${still[0].replace('You', 'you')}` : listNames(still)} ${still.length > 1 || still[0] === 'You' ? 'play' : 'plays'} on.`}
      />

      {scene && (
        <CombatCutsceneModal
          kicker={scene.kind === 'season' ? 'A new season' : 'An event'} title={sceneTitle} subtitle={withNames(state, scene.summary, me?.id ?? null)} accentColor="#f59e0b"
          autoCloseMs={Math.max(READ_SCENE_MS, readingMs(`${sceneTitle} ${scene.summary}`))} peekBoard={peeking} onTogglePeek={() => setPeeking((on) => !on)} onClose={closeScene}
          onDisableCutscenes={() => { setCutscenesEnabled(false); closeScene(); }}
        >
          <div className="ev-scene">
            <img src={scene.image} alt="" />
            {scene.kind === 'season' && eventPlayer && <div>{Array.from({ length: eventPlayer.totalWorkers }, (_, i) => <span key={i} style={{ animationDelay: `${i * 130}ms` }}><WorkerShape player={eventPlayer} /></span>)}</div>}
          </div>
        </CombatCutsceneModal>
      )}

      {asked && state.pending && me && !scene && (
        <ChoiceWindow key={`${state.nextLogId}-${state.steps?.length ?? 0}-${JSON.stringify(state.pending)}`} state={state} me={me} onAnswer={(answer) => act({ type: 'answer', ...answer })} onLook={setTarget} />
      )}
      {rules}
      {logOpen && <LogSheet state={state} meId={me?.id ?? null} onOpen={lookAt} onClose={() => setLogOpen(false)} />}
      {target?.kind === 'card' && (
        <CardSheet state={state} me={me} mine={mine} target={target} onClose={() => setTarget(null)} onSend={send} onPlay={(source, index, plan) => act({ type: 'play-card', source, index, ...plan })} />
      )}
      {target?.kind === 'place' && <PlaceSheet state={state} me={me} mine={mine} place={target.place} onClose={() => setTarget(null)} onSend={send} />}
      {question?.kind === 'place' && (
        <AskFirst title="Not enough room in your hand" theme="forest" yes="Send the worker" onNo={() => setQuestion(null)} onYes={() => act({ type: 'place', place: question.place })}>{question.warning} You could play a card first.</AskFirst>
      )}
      {question?.kind === 'summer' && (
        <AskFirst title="Start summer now?" theme="forest" yes="Start summer" onNo={() => setQuestion(null)} onYes={() => act({ type: 'prepare-season' })}>Summer offers you cards from the Meadow. {question.warning} You could play a card first.</AskFirst>
      )}
      {question?.kind === 'finish' && (
        <AskFirst title="Finish your year?" theme="forest" yes="I’m finished" no="Go on playing" onNo={() => setQuestion(null)} onYes={() => act({ type: 'prepare-season' })}>You could still {question.left}. After this you do nothing more in this game, and your points are counted at the end.</AskFirst>
      )}
      {hotkeysOpen && <HotkeysGuideModal title="Everdell Hotkeys" shortcuts={EV_HOTKEYS} onClose={() => setHotkeysOpen(false)} />}
      {handOver.cover}
      {rows && (
        <FinalCount
          match={state.seed} players={state.players.map((p) => ({ id: p.id, name: p.name, color: p.color }))} rows={rows} winners={state.winners} reason={reason} meId={shared ? null : me?.id ?? null} theme="forest"
          next={<NextGame lan={lan} seats={state.players} onLocal={newGame} theme="forest" />}
        />
      )}
    </div>
  );
};
