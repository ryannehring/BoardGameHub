import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Keyboard, ListOrdered, Scale, Sparkles, UserPlus, Users } from 'lucide-react';
import { HotkeysGuideModal } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { holdTaps } from '../../hub/taps';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useMediaQuery } from '../../hub/useViewport';
import { ClothMap, RegionList, type MapMarks } from './components/ClothMap';
import { Composer, openActs, type MapHook } from './components/Composer';
import { SuitBadge } from './components/CardFaces';
import { CourtPanel, Mine, Pills } from './components/Courts';
import { DiscardPanel, PromptPanel, WakhanAsks } from './components/Dock';
import { Market } from './components/Market';
import { BattleScene, CheckScene } from './components/Scenes';
import { WakhanWindow } from './components/Wakhan';
import { CardWindow, ForceWindow, LogWindow, PersonWindow, RegionWindow, RulesWindow, ScoreWindow, SuitWindow, type Open } from './components/Windows';
import { computerStep, personStep, stepOf } from './computer';
import { SUIT_NAME } from './data';
import { actorSeat, apply, busy, isPrinted } from './engine';
import { PAMIR_GUIDE } from './guide';
import { follow, type Ledger } from './ledger';
import { LegacyCourt, LegacyPlay } from './LegacyPanel';
import { capital, endReason, finalRows, freeCards, inForce, newsFor, nowText, pauseAfter, redInMarket, redWords, say, sideChange, STEP_MS } from './tell';
import type { Action, ActKind, Card, CourtCard, PamirState, RegionId, Side } from './types';
import { PAMIR_HOTKEYS, PAMIR_SETUP_WAVES, placeOf, seatCylinderSrc, SETUP_LINE_MS } from './viewHelpers';
import { listed, SIDE } from './words';

type Tab = 'market' | 'map' | 'courts';
const TABS: readonly { id: Tab; label: string }[] = [{ id: 'market', label: 'Market' }, { id: 'map', label: 'Map' }, { id: 'courts', label: 'Courts' }];

/** After one's own move a phone shows where the pieces arrive, long enough to look at them. */
const SHOW_MS = 4200;
/** The same when the next question is waiting already. */
const SHOW_FIRST_MS = 1900;
const HINT_MS = 4000;
/** Here one's own cards have no room for all their symbols. */
const SMALL_LAPTOP = '(min-width: 1000px) and (max-width: 1239px) and (max-height: 820px)';
/** Keys that were meant for the question before. */
const JUST_ASKED_MS = 500;

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

/** The pieces of the last table become the pieces of this one. */
function useLedger(game: PamirState): Ledger {
  const last = useRef<Ledger | null>(null);
  const ledger = useMemo(() => follow(last.current, game), [game]);
  useLayoutEffect(() => { last.current = ledger; }, [ledger]);
  return ledger;
}

/** Where in the market each card was seen last: it sets off from there. */
function useSlots(game: PamirState): (cardId: string) => string | undefined {
  const slots = useRef(new Map<string, string>());
  game.market.forEach((row, r) => row.forEach(({ card }, col) => { if (card) slots.current.set(card.id, `slot-${r}-${col}`); }));
  return (cardId) => slots.current.get(cardId);
}

interface PamirTableProps {
  game: PamirState;
  lan: ReturnType<typeof useLanRoom<PamirState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const PamirTable: React.FC<PamirTableProps> = ({ game, lan, onNewGame, onBackHome, onSit }) => {
  const isPhone = useIsPhone();
  const isSmallLaptop = useMediaQuery(SMALL_LAPTOP);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('pax-pamir');
  const tips = useFirstTimeTips('pax-pamir');
  const { players, seed } = game;
  const printed = isPrinted(game);
  const actor = actorSeat(game);
  const playing = !game.over;

  const fresh = playing && game.told === 1 && (game.turn ?? 0) === 0 && game.checks === 0;
  const setup = useSetupChoreography({ matchKey: String(seed), waves: PAMIR_SETUP_WAVES, enabled: fresh, settleDurationMs: SETUP_LINE_MS });

  const [open, setOpen] = useState<Open | null>(null);
  const [peek, setPeek] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onToggle = (e: Event) => {
      if (e.target instanceof HTMLDetailsElement && e.target.classList.contains('hm-menu')) setMenuOpen(e.target.open);
    };
    root.addEventListener('toggle', onToggle, true);
    return () => root.removeEventListener('toggle', onToggle, true);
  }, []);

  // ---- What this screen has not told yet. A page that has just been opened starts with the next event. ----
  const report = game.lastDominance ?? null;
  const battle = game.lastBattle ?? null;
  const [seenCheck, setSeenCheck] = useMatchMemory('pax.seenCheck', seed, game.checks);
  const [seenBattle, setSeenBattle] = useMatchMemory('pax.seenBattle', seed, battle?.n ?? 0);
  const newCheck = report && game.checks > seenCheck ? report : null;
  const newBattle = battle && !battle.open && (battle.n ?? 0) > seenBattle ? battle : null;
  useEffect(() => {
    if (cutscenesEnabled) return;
    if (newCheck) setSeenCheck(game.checks);
    if (newBattle) setSeenBattle(newBattle.n!);
  }, [cutscenesEnabled, newCheck, newBattle]);
  const scene = !cutscenesEnabled || open ? null : newBattle ? 'battle' : newCheck ? 'check' : null;
  const untold = cutscenesEnabled && newCheck ? newCheck.n ?? null : null;
  /** Points as far as they have been told here. */
  const vp = players.map((person) => person.vp - (cutscenesEnabled ? newCheck?.awards[person.id]?.vpDelta ?? 0 : 0));

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = players.filter((person) => !person.ai || person.standIn);
  const shared = !online && people.length > 1;
  const actorPerson = actor === null ? null : players[actor]!;
  const next = actorPerson && !actorPerson.ai && !scene && !open && !setup.isAnimating ? { id: String(actorPerson.id), name: actorPerson.name } : null;
  const { holder, cover } = useHandOver(next, shared, 'burgundy', seed);
  const sitting = online ? lan.controlledPlayerId : shared ? holder : String(people[0]?.id ?? 0);
  const viewer = sitting === null ? null : Number(sitting);
  const viewed = viewer === null ? null : players[viewer] ?? null;
  /** "You" is only clear on a device of one's own. */
  const me = shared ? null : viewer;
  const mine = playing && viewer !== null && actor === viewer && !players[viewer]!.ai && !setup.isAnimating;
  const idle = mine && !busy(game);
  useTableTurn({ mine, online, name: 'Pax Pamir' });

  // ---- What is chosen on this screen ----
  const step = stepOf(game);
  const [chosen, setChosen] = useChoice<{ card: string; act: ActKind | null } | null>(step, null);
  const [playingCard, setPlayingCard] = useChoice<string | null>(step, null);
  const [throwing, setThrowing] = useChoice<string | null>(step, null);
  const [asking, setAsking] = useChoice<'end' | { card: CourtCard; side: Side } | null>(step, null);
  const [hint, setHint] = useChoice<string | null>(step, null);
  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => setHint(null), HINT_MS);
    return () => window.clearTimeout(timer);
  }, [hint]);
  const [hook, setHook] = useState<MapHook | null>(null);
  const using = idle && chosen ? viewed?.court.find((card) => card.id === chosen.card) ?? null : null;
  const acts = using && printed ? openActs(game, using) : [];
  const mode = chosen?.act && acts.includes(chosen.act) ? chosen.act : acts.length === 1 ? acts[0]! : null;
  const question = mine ? game.prompt ?? null : null;
  const covered = Boolean((scene && !peek) || open || asking);

  // ---- Moves ----
  /** The map changes because of this player. */
  const acted = useRef(false);
  const act = (action: Action) => {
    try {
      apply(game, action);
    } catch (error) {
      setHint(error instanceof Error ? error.message : 'That is not possible.');
      return;
    }
    setOpen(null);
    acted.current = action.type !== 'end' && action.type !== 'discard';
    lan.mutateShared((now) => personStep(now, viewer, action), (then, now) => stepOf(then) === stepOf(now));
  };
  const play = (card: CourtCard, side: Side) => {
    setOpen(null);
    if (sideChange(game, card, viewer!)?.lost) setAsking({ card, side });
    else act({ type: 'play', cardId: card.id, side });
  };
  const endTurn = () => (game.actionsTaken < 2 ? setAsking('end') : act({ type: 'end' }));
  const nothingLeft = idle && game.actionsTaken >= 2 && !(printed && freeCards(game).length);
  const onHand = (card: CourtCard) => (idle && !printed && game.actionsTaken < 2 ? setPlayingCard(card.id) : setOpen({ kind: 'card', card }));
  const canUse = (card: CourtCard) => idle && !viewed?.used.includes(card.id) && (printed ? openActs(game, card).length > 0 : card.suit === game.favored || game.actionsTaken < 2);
  const onCourt = (card: CourtCard) => {
    if (canUse(card)) setChosen({ card: card.id, act: null });
    else setOpen({ kind: 'card', card });
  };

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const { mutateShared, runsComputers } = lan;
  const computerMoves = Boolean(playing && actorPerson?.ai && runsComputers && !setup.isAnimating && (online || !covered));
  /** The scene on this device has told it already, so nobody has to read it once more. */
  const toldHere = useRef<PamirState | null>(null);
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared(computerStep, undefined, true);
    }, toldHere.current === game ? STEP_MS : pauseAfter(game, online));
    return () => window.clearTimeout(timer);
  }, [game, computerMoves, mutateShared]);

  const closeScene = () => {
    setPeek(false);
    toldHere.current = game;
    if (scene === 'battle') setSeenBattle(battle!.n!);
    else setSeenCheck(game.checks);
  };
  const noScenes = () => {
    setCutscenesEnabled(false);
    closeScene();
  };

  // ---- Phones: one thing at a time ----
  const [tab, setTab] = useState<Tab>('market');
  const onMap = useMemo(() => JSON.stringify([game.armies, game.roads, game.tribes]), [game]);
  const onCards = useMemo(() => JSON.stringify(players.flatMap(({ court }) => court.flatMap(({ id, spies }) => (spies.length ? [[id, spies]] : [])))), [players]);
  const [shows, setShows] = useState<{ n: number; part: Tab; on: boolean }>({ n: 0, part: 'map', on: false });
  const [before, setBefore] = useState({ onMap, onCards });
  if (before.onMap !== onMap || before.onCards !== onCards) {
    // Before anything is painted: the next question may be about another part of the table.
    setBefore({ onMap, onCards });
    if (acted.current) setShows({ n: shows.n + 1, part: before.onMap !== onMap ? 'map' : 'courts', on: true });
  }
  useEffect(() => {
    if (!shows.on || covered) return;
    const timer = window.setTimeout(() => setShows({ ...shows, on: false }), question ? SHOW_FIRST_MS : SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [shows, covered, question?.n]);
  useEffect(() => { acted.current = false; }, [game.active]);
  const about: Tab | null = hook ? hook.about : shows.on ? shows.part : !question ? null
    : question.kind === 'spy' || question.kind === 'blackmail' || question.kind === 'safe-house' ? 'courts'
    : question.kind === 'road' || question.kind === 'rebuke' || question.options.some(({ value }) => /^(army|road|tribe):/.test(value)) ? 'map' : null;
  const [byHand, setByHand] = useChoice<Tab | null>(`${hook?.about} ${question?.n} ${chosen?.card} ${mode} ${shows.n}`, null);
  const shown = byHand ?? about ?? tab;
  const goTo = (to: Tab) => {
    setTab(to);
    setByHand(to);
  };
  /** Whoever touches it wants to keep it. */
  const stay = () => {
    if (!shows.on || byHand) return;
    setShows({ ...shows, on: false });
    goTo(shows.part);
  };
  // Another part of the table comes by itself: a finger that was on its way meant the one before.
  const asWas = useRef(shown);
  useLayoutEffect(() => {
    if (asWas.current !== shown && !byHand) holdTaps();
    asWas.current = shown;
  }, [shown]);
  /** What has changed in a part of the table since it was looked at here. */
  const inCourts = useMemo(() => JSON.stringify(players.map(({ court }) => court.map(({ id, spies }) => [id, spies]))), [players]);
  const looked = useRef({ map: onMap, courts: inCourts });
  if (shown === 'map') looked.current.map = onMap;
  if (shown === 'courts') looked.current.courts = inCourts;
  const isNew = (part: Tab) => (part === 'map' ? looked.current.map !== onMap : part === 'courts' && looked.current.courts !== inCourts);

  // ---- The map ----
  const ledger = useLedger(game);
  const boughtFrom = useSlots(game);
  /** A question about a place can be answered on the map as well. */
  const asked: MapMarks | null = question && {
    borders: question.options.flatMap(({ value, disabled }) => (disabled || !(question.kind === 'road' || value.startsWith('road:')) ? [] : [value.replace(/^road:/, '')])),
    regions: question.options.flatMap(({ value, disabled }) => (disabled ? [] : question.kind === 'rebuke' ? [value as RegionId] : value.startsWith('army:') ? [value.slice(5) as RegionId] : [])),
  };
  const answer = (value: string) => act({ type: 'answer', value });
  const onRegion = (region: RegionId) => {
    if (asked?.regions?.includes(region)) return answer(question!.kind === 'rebuke' ? region : `army:${region}`);
    if (!hook?.region(region)) setOpen({ kind: 'region', region });
  };
  const onBorder = (border: string) => (asked ? answer(question!.kind === 'road' ? border : `road:${border}`) : hook?.border(border));

  // ---- Keyboard ----
  const askedAt = useRef(0);
  useLayoutEffect(() => { askedAt.current = performance.now(); }, [question?.n]);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and dialogs of the hub have their own keys.
      if (scene || cover || open?.kind === 'hotkeys' || document.querySelector('dialog[open]')) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        if (chosen) setChosen(null);
        else if (playingCard) setPlayingCard(null);
      } else if (key === '?') setOpen({ kind: 'hotkeys' });
      else if (key === 'l') setOpen({ kind: 'log' });
      else if (key === 'g' || key === 'r') setOpen({ kind: 'rules' });
      else if (key === 's') setOpen({ kind: 'score' });
      else if (key === 'w' && game.wakhan && printed) setOpen({ kind: 'wakhan' });
      else if (key === 'c') toggleCutscenes();
      else if (key === 'e' && idle && !using && !legacyCard) endTurn();
      else if (question && /^[1-9]$/.test(key) && performance.now() - askedAt.current > JUST_ASKED_MS) {
        const option = question.options[Number(key) - 1];
        if (option && !option.disabled) answer(option.value);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---- The end ----
  /** The winner has been named here, so the rest of the table may say it as well. */
  const [counted, setCounted] = useMatchMemory('pax.counted', seed, false);
  const eager = players.filter(({ id }) => id !== viewer && lan.lobby?.again?.includes(lan.seatOwners[String(id)] ?? '')).map(({ name }) => name);

  // ---- The parts of the table ----
  const read = (card: Card) => setOpen({ kind: 'card', card });
  const close = () => setOpen(null);
  const menu = (
    <GameMenu
      theme="burgundy" seed={seed} guide={PAMIR_GUIDE} playing={playing} onRules={() => setOpen({ kind: 'rules' })}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        ...(onSit && playing ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
        { id: 'log', label: 'What happened so far', icon: <ListOrdered size={15} />, onClick: () => setOpen({ kind: 'log' }) },
        { id: 'score', label: 'If it were scored now', icon: <Scale size={15} />, onClick: () => setOpen({ kind: 'score' }) },
        ...(game.wakhan && printed ? [{ id: 'wakhan', label: 'How Wakhan decides', icon: <Users size={15} />, onClick: () => setOpen({ kind: 'wakhan' as const }) }] : []),
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rules', label: 'All the rules', icon: <BookOpen size={15} />, onClick: () => setOpen({ kind: 'rules' }) },
        ...(isPhone ? [] : [{ id: 'hotkeys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setOpen({ kind: 'hotkeys' as const }) }]),
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );
  const news = counted ? (eager.length ? [`${listed(eager)} ${eager.length === 1 ? 'wants' : 'want'} to play again.`] : null) : newsFor(game, viewer, me, untold);
  const shownNews = online && me === null ? (news?.[0] ?? null) : news;
  const line = (
    <TurnLine theme="burgundy" className="pp-turn" mine={mine && !scene} last={lan.error ?? hint ?? shownNews}>
      {nowText({ state: game, me: shared ? viewer : me, mine, shared, card: using, act: mode, setup: setup.isAnimating, checking: untold !== null, counted })}
    </TurnLine>
  );
  const end = (
    <button
      type="button" className={`pp-btn pp-end${nothingLeft ? ' is-gold' : ''}`} data-testid="pp-end" disabled={!idle} onClick={endTurn}
      title={idle ? undefined : mine ? 'Finish what is open first.' : 'It is not your turn.'}
    >
      End turn
    </button>
  );
  const red = redWords(game, isPhone);
  const lasting = inForce(game, me);
  const chips = (
    <div className="pp-chips">
      <button type="button" onClick={() => setOpen({ kind: 'suit' })}><SuitBadge suit={game.favored} /><span>{SUIT_NAME[game.favored]} <small>is favored</small></span></button>
      <button type="button" data-red={redInMarket(game) || undefined} onClick={() => setOpen({ kind: 'score' })}><i aria-hidden="true" /><span>{red.title} <small>{red.text}</small></span></button>
      {lasting.length > 0 && <button type="button" onClick={() => setOpen({ kind: 'force' })}><span>{lasting.length === 1 ? lasting[0]!.name : `${lasting.length} events`} <small>{isPhone ? 'in force' : 'until the next check'}</small></span></button>}
    </div>
  );

  const tip = !idle || covered || chosen || playingCard ? null
    : !viewed!.hand.length && !viewed!.court.length ? { id: 'buy', title: 'Your first card', text: 'Tap a card to read what it does, then buy it. The ones in the left column are free. It goes into your hand.' }
    : viewed!.hand.length > 0 && game.actionsTaken < 2 && !viewed!.court.length ? { id: 'hand', title: 'Now play it', text: 'The card is in your hand. Tap it there and play it: only then its symbols happen, and it lies in front of you.' }
    : viewed!.court.some(canUse) ? { id: 'court', title: 'Your cards can act', text: 'Tap a card in front of you to use what it can do. Cards of the favored suit do it for free.' }
    : null;
  const coach = tip && tips.isNew(tip.id) && <div className="tc-theme pp-tip" data-theme="burgundy"><CoachTip tips={tips} id={tip.id} title={tip.title}>{tip.text}</CoachTip></div>;

  const holdCards = Boolean(scene && !peek);
  const map = (
    <ClothMap
      game={game} ledger={ledger} me={me} points={vp} marks={asked ?? hook?.marks} onRegion={onRegion} onBorder={onBorder} onBlocks={() => setOpen({ kind: 'score' })}
      hold={holdCards || (isPhone && shown !== 'map')} inPane={isPhone} className={setup.waveClass('board')}
    >
      {isPhone && <RegionList game={game} me={me} marks={asked ?? hook?.marks} onRegion={onRegion} />}
    </ClothMap>
  );
  const buyer = viewer ?? game.active;
  const market = <Market game={game} buyer={buyer} open={idle} hold={holdCards} onCard={read}>{isPhone && coach}</Market>;
  // From whoever comes after this player on, as they sit around the table.
  const around = players.map((_person, i) => players[((viewer ?? -1) + 1 + i) % players.length]!);
  const courts = (
    <div className="pp-courts">
      {around.filter((person) => isPhone || person !== viewed).map((person) => (
        <CourtPanel
          key={person.id} game={game} person={person} ledger={ledger} me={me} open={idle && person === viewed} chosen={using?.id} hold={holdCards}
          onCard={person === viewed ? onCourt : read} onPerson={(seat) => setOpen({ kind: 'person', seat })} onWakhan={() => setOpen({ kind: 'wakhan' })}
        />
      ))}
    </div>
  );

  const legacyCard = idle && !printed ? viewed?.hand.find((card) => card.id === playingCard) ?? null : null;
  const dock = mine && !setup.isAnimating && (
    game.wakhan?.ask ? <WakhanAsks key={`${game.wakhan.ask.kind}-${game.wakhan.ask.seat}-${game.wakhan.ask.cardId}-${game.wakhan.ask.amount}-${game.wakhan.ask.act ?? ''}`} game={game} onAnswer={(pay) => act({ type: 'answer-bribe', pay })} />
      : question ? <PromptPanel key={question.n} game={game} prompt={question} me={viewer} onAnswer={answer} />
      : game.pending ? <DiscardPanel key={step} game={game} pile={game.pending.pile} chosen={throwing} onChoose={setThrowing} onCard={read} onGo={(index) => act({ type: 'discard', pile: game.pending!.pile, index })} />
      : legacyCard ? <LegacyPlay key={legacyCard.id} game={game} card={legacyCard} act={act} onMap={setHook} onCancel={() => setPlayingCard(null)} />
      : using && !printed ? <LegacyCourt key={using.id} game={game} card={using} act={act} onMap={setHook} onCancel={() => setChosen(null)} />
      : using ? <Composer key={using.id} game={game} card={using} mode={mode} onMode={(kind) => setChosen({ card: using.id, act: kind })} act={act} onMap={setHook} onCard={read} onCancel={() => setChosen(null)} />
      : null
  );
  const own = viewed ? (
    <Mine
      game={game} person={viewed} ledger={ledger} me={viewer} small={isPhone || isSmallLaptop} open={idle} chosen={using?.id ?? null} hold={holdCards} boughtFrom={boughtFrom} onHand={onHand} onCourt={onCourt}
    />
  ) : online && playing ? (
    <p className="pp-watch">You are watching. {onSit && <button type="button" className="pp-btn" onClick={onSit}>Take a seat</button>}</p>
  ) : null;

  // ---- The big moments ----
  const told = game.log.find((entry) => typeof entry !== 'string' && (entry.moment || (!cutscenesEnabled && entry.n === report?.n)));
  const moment = told && typeof told !== 'string' ? told : null;
  const changer = moment?.moment === 'side' ? Number(/^\{(\d)/.exec(moment.text)?.[1] ?? -1) : -1;
  const momentTitle = moment?.moment === 'red' ? 'A red card!' : changer >= 0 ? (changer === me ? 'You change sides' : `${players[changer]!.name} changes sides`) : 'Dominance Check';

  return (
    <div ref={rootRef} className="pp-root" data-phone={isPhone || undefined} data-shown={shown} data-dock={Boolean(dock) || undefined}>
      <header className="pp-top">
        {chips}
        <Pills game={game} me={me} actor={actor} vp={vp} onPerson={(seat) => setOpen({ kind: 'person', seat })} />
        {menu}
      </header>
      <div className="pp-now">
        {line}{!isPhone && end}
        <div className="pp-away">
          <AwayNote
            lan={lan} seats={players.filter((person) => !person.wakhan).map(({ id, name, standIn }) => ({ id: String(id), name, standIn }))}
            waitingFor={playing && actor !== null && actor !== viewer ? String(actor) : null}
            onStandIn={(id, on) => mutateShared((now) => apply(now, { type: 'stand-in', seat: Number(id), on }), () => true, true)}
          />
        </div>
      </div>
      {isPhone && (
        <nav className="pp-tabs" aria-label="Parts of the table">
          {TABS.map(({ id, label }) => <button key={id} type="button" aria-pressed={shown === id} data-new={isNew(id) || undefined} onClick={() => goTo(id)}>{label}</button>)}
          {end}
        </nav>
      )}
      <main className="pp-table">
        <div className="pp-zone" onPointerDown={stay}>
          <div className="pp-pane is-map" data-off={(isPhone && shown !== 'map') || undefined}>{map}</div>
          <div className={`pp-pane is-market ${setup.waveClass('market')}`} hidden={isPhone && shown !== 'market'}>{market}</div>
          <div className="pp-pane is-courts" hidden={isPhone && shown !== 'courts'}>{courts}</div>
        </div>
        <div className={`pp-mine ${setup.waveClass('own')}`}><div className="pp-beside">{!isPhone && coach}{dock}{!(isPhone && dock) && <div className="pp-rest">{own}</div>}</div></div>
      </main>

      <SetupStageToast setup={setup} />
      <Moment id={moment?.n ?? 'none'} theme="burgundy" hold={covered || setup.isAnimating || menuOpen} title={momentTitle} text={moment ? capital(say(game, moment.text, me).replace(/^Dominance Check: /, '')) : ''} />

      {open?.kind === 'card' && (
        <CardWindow
          key={open.card.id} game={game} ledger={ledger} me={viewer} card={open.card} seat={buyer} open={idle} canUse={placeOf(game, open.card.id)?.card.kind === 'court' && canUse(placeOf(game, open.card.id)!.card as CourtCard)}
          playBlocker={idle ? (game.actionsTaken >= 2 ? 'Both actions are used up. You can play it on your next turn.' : null) : mine ? 'Finish what is open first.' : 'You can play it when it is your turn.'}
          onBuy={(row, col) => act({ type: 'purchase', row: row as 0 | 1, col })} onPlay={play} onUse={(card) => { setOpen(null); setChosen({ card: card.id, act: null }); }} onClose={close}
        />
      )}
      {open?.kind === 'region' && <RegionWindow game={game} ledger={ledger} me={me} region={open.region} onOpen={setOpen} onClose={close} />}
      {open?.kind === 'person' && <PersonWindow game={game} ledger={ledger} me={me} seat={open.seat} onOpen={setOpen} onClose={close} />}
      {open?.kind === 'score' && <ScoreWindow game={game} ledger={ledger} me={me} onOpen={setOpen} onClose={close} />}
      {open?.kind === 'suit' && <SuitWindow game={game} ledger={ledger} me={me} onOpen={setOpen} onClose={close} />}
      {open?.kind === 'force' && <ForceWindow game={game} ledger={ledger} me={me} onOpen={setOpen} onClose={close} />}
      {open?.kind === 'log' && <LogWindow game={game} me={me} untold={untold} onClose={close} />}
      {open?.kind === 'rules' && <RulesWindow onClose={close} />}
      {open?.kind === 'wakhan' && <WakhanWindow game={game} onClose={close} />}
      {open?.kind === 'hotkeys' && <HotkeysGuideModal title="Keys" shortcuts={PAMIR_HOTKEYS} onClose={close} />}

      {asking === 'end' && (
        <AskFirst title="End your turn?" yes="End my turn" no="Go on playing" theme="burgundy" onNo={() => setAsking(null)} onYes={() => act({ type: 'end' })}>
          You still have {game.actionsTaken ? '1 action' : '2 actions'}.
        </AskFirst>
      )}
      {asking && asking !== 'end' && (
        <AskFirst title={`Join ${SIDE[asking.card.loyalty]}?`} yes="Play it and change sides" no="Keep the card" theme="burgundy" onNo={() => setAsking(null)} onYes={() => act({ type: 'play', cardId: asking.card.id, side: asking.side })}>
          {sideChange(game, asking.card, viewer!)?.text}
        </AskFirst>
      )}

      {game.over && untold === null && (
        <div onClick={() => { if (!counted) setCounted(true); }}>
          <FinalCount
            match={seed} players={players.map(({ id, name }) => ({ id: String(id), name, image: seatCylinderSrc(id) }))} rows={finalRows(game)} winners={game.winners.map(String)} reason={endReason(game, me)}
            meId={me === null ? null : String(me)} theme="burgundy" next={<NextGame lan={lan} seats={people.map(({ id, name }) => ({ id: String(id), name }))} onLocal={onNewGame} theme="burgundy" />}
          />
        </div>
      )}
      {scene === 'battle' && <BattleScene key={newBattle!.n} game={game} me={me} battle={newBattle!} peek={peek} onPeek={() => setPeek(!peek)} onOff={noScenes} onClose={closeScene} />}
      {scene === 'check' && <CheckScene key={game.checks} game={game} me={me} report={newCheck!} peek={peek} onPeek={() => setPeek(!peek)} onOff={noScenes} onClose={closeScene} />}
      {cover}
    </div>
  );
};
