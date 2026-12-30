import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Dices, Keyboard, ListTree, QrCode, ScrollText, Sparkles, UserPlus, X } from 'lucide-react';
import { HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useFreshScreen, useMatchMemory } from '../../hub/partyCoach';
import { AwayNote, Moment, TurnLine, useTableTurn } from '../../hub/tableCoach';
import { TableDialog } from '../../hub/TableDialog';
import { NextGame } from '../../hub/tableRoom';
import { useTvHotkeys, type TvRole } from '../../hub/tvRoom';
import { TvTutorialOverlay } from '../../hub/TvTutorial';
import { useAwaySeats } from '../../hub/useAwaySeats';
import { useGlide } from '../../hub/useGlide';
import type { useLanRoom } from '../../hub/useLanRoom';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useMediaQuery } from '../../hub/useViewport';
import { listNames } from '../../hub/words';
import { runSingleAiStep } from './ai';
import { TeamChoice } from './ChooseRacers';
import { DeskTable } from './DeskTable';
import { applyAction, getActiveActors, getPlayer } from './engine';
import { MAGICAL_ATHLETE_GUIDE } from './guide';
import { CardsWindow, LogWindow, RulesWindow, SpaceWindow, type OpenWindow } from './MagicalAthleteHelpCard';
import { PhoneMoveCam } from './PhoneMoveCam';
import { PhoneTable, type PhoneTab } from './PhoneTable';
import { Question, racerOf } from './Question';
import { RaceCutscene } from './RaceCutscene';
import { RaceOver } from './RaceOver';
import { RollSpotlight, useRollSpeed } from './RollSpotlight';
import { hitsFor, lastEventId, latestNews, momentOf, monsterLine, movingLine, newsFor, raceRows, tieText, turnLine } from './tell';
import { TvView } from './TvView';
import { MAGICAL_ATHLETE_TUTORIAL_LEGEND, MAGICAL_ATHLETE_TUTORIAL_SLIDES } from './tvTutorial';
import type { ActiveRacer, CutsceneEvent, MagicalAthleteAction, MagicalAthleteState, RacerId, TrackSpace } from './types';
import { useAnnouncement, useRaceShow } from './useRaceShow';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1–9'], label: 'Choose one of the racers, numbers or answers' },
  { keys: ['Enter', 'Space'], label: 'The big button: roll, walk, take the racer' },
  { keys: ['P'], label: 'Look at the board while a pop-up is open' },
  { keys: ['G'], label: 'All rules and racers' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['+', '-', '0'], label: 'Make the board larger or smaller' },
  { keys: ['Esc'], label: 'Close' },
  { keys: ['?'], label: 'This list' },
];

/** For each step of a computer player: long enough to see who acts, and what it has done before. */
const COMPUTER_STEP_MS = 1300;
/** In a room, the race goes on although somebody leaves a pop-up open on the device that moves the computers. */
const PATIENCE_MS = 20_000;

/** Same bar as TurnLine, for a device that is only watching (no "your last turn"). */
const WatchingLine: React.FC<{ last: string | readonly string[] | null; children: React.ReactNode }> = ({ last, children }) => {
  const [open, setOpen] = useState(false);
  const news = (typeof last === 'string' ? [last] : last ?? []).filter(Boolean);
  return (
    <div className="tc-turn tc-theme ma-line" data-theme="arcade">
      <div role="status" aria-live="polite">
        <span>{children}</span>
        {news.length > 0 && <small key={`${news.length} ${news[0]}`}>{news[0]}</small>}
      </div>
      {news.length > 1 && <button type="button" onClick={() => setOpen(true)} aria-label={`See all ${news.length} recent moves`}><ListTree size={20} aria-hidden="true" />{news.length}</button>}
      {open && (
        <TableDialog label="Recent moves" onDismiss={() => setOpen(false)} maxWidth={520} className="bgh-dialog tc-dialog">
          <header>
            <h2>Recent moves</h2>
            <button type="button" className="tc-close" onClick={() => setOpen(false)} aria-label="Close: Recent moves"><X size={22} /></button>
          </header>
          <ol className="tc-news">{[...news].reverse().map((text, i) => <li key={i}>{text}</li>)}</ol>
        </TableDialog>
      )}
    </div>
  );
};

/** What the table waits for. A tap that arrives late must not answer another question. */
const questionOf = (s: MagicalAthleteState): string =>
  JSON.stringify([s.phase, s.raceNumber, ...(s.phase === 'race_select' ? [] : [s.draftWave, s.draftCursor, s.promptQueue[0] ?? null])]);

/** What a view needs to show the table. */
export interface TableView {
  /** The table as far as this device has shown it: it waits for the dice and the walk. */
  state: MagicalAthleteState;
  meId: string | null;
  hops: ReturnType<typeof useRaceShow>['hops'];
  menu: React.ReactNode;
  line: React.ReactNode;
  /** What this player decides now, or what came of it. */
  decide: React.ReactNode;
  /** The racer that is asked about: it is on the screen already. */
  asked: string | null;
  /** What has happened to this player’s racers since the last tap. */
  hits: readonly string[];
  tip: React.ReactNode;
  onCards: (cards: RacerId[]) => void;
  onSpace: (space: TrackSpace, racers: ActiveRacer[]) => void;
}

interface MagicalAthleteTableProps {
  state: MagicalAthleteState;
  lan: ReturnType<typeof useLanRoom<MagicalAthleteState>>;
  role: TvRole;
  /** The same people once more, on this device. */
  onAgain: () => void;
  onNewGame: () => void;
  /** Somebody who only watches wants to play after all. */
  onTakeSeat?: () => void;
  onBackHome: () => void;
}

export const MagicalAthleteTable: React.FC<MagicalAthleteTableProps> = ({ state, lan, role, onAgain, onNewGame, onTakeSeat, onBackHome }) => {
  const isPhone = useIsPhone();
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('magical-athlete');
  const { speed, timing, cycleRollSpeed } = useRollSpeed();
  const tips = useFirstTimeTips('magical-athlete');

  // ---- Who is at this device ----
  const { isTv, isHandheld } = role;
  const online = Boolean(lan.roomId);
  const meId = isTv ? null : online ? lan.controlledPlayerId : state.players.find((p) => !p.isAi)?.id ?? null;
  const me = getPlayer(state, meId);
  const awake = me && !me.isAi ? me : null;
  const match = `${lan.roomId ?? 'here'} ${state.seed}`;

  // ---- The dice, the walks and the scenes, one after the other ----
  const [tab, setTab] = useState<PhoneTab>('race');
  /** Next to a TV, a phone plays only what somebody has to read, and what happens to its own racer. */
  const plays = useCallback(({ kind, playerIds }: CutsceneEvent) => {
    if (!isHandheld) return true;
    if (kind === 'elimination' || kind === 'swap') return Boolean(meId && playerIds?.includes(meId));
    return kind !== 'podium' && kind !== 'twist_result';
  }, [isHandheld, meId]);
  const onTrackTab = isPhone && !isTv && tab === 'track';
  const show = useRaceShow(state, { match, scenes: cutscenesEnabled, plays, moves: speed !== 'off', timing, keepCard: !onTrackTab });
  const { shown, spot, hops, scene, idle } = show;
  const over = state.phase === 'game_over';
  // The result comes when the last scene is over, and then it stays.
  const [counted, setCounted] = useState(false);
  useEffect(() => {
    if (over && idle) setCounted(true);
  }, [over, idle]);

  // ---- Windows over the table ----
  const [open, setOpen] = useState<OpenWindow | null>(null);
  const [cards, setCards] = useState<RacerId[] | null>(null);
  const [joining, setJoining] = useState(false);
  const openRules = () => { setCards(null); setOpen({ kind: 'rules' }); };
  const [showKeys, setShowKeys] = useState(false);
  const [showTvTutorial, setShowTvTutorial] = useState(false);
  const covered = Boolean(open || cards || joining || showKeys || showTvTutorial);

  // ---- Moves ----
  const [since, setSince] = useMatchMemory('ma.since', match, lastEventId(state));
  const question = questionOf(shown);
  const [mark, setMark] = useState<{ question: string; id: RacerId } | null>(null);
  const picked = mark?.question === question ? mark.id : null;
  const act = (action: MagicalAthleteAction) => {
    if (action.type !== 'TOGGLE_SELECT_RACER') setSince(lastEventId(state));
    void lan.mutateShared(
      (now) => (getPlayer(now, meId)?.isAi ? now : applyAction(now, action)),
      (then, now) => questionOf(then) === questionOf(now),
    );
  };

  const announced = useAnnouncement(momentOf(shown, meId), idle && !scene && !covered);

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const { mutateShared, runsComputers } = lan;
  const computerIsNext = state.phase !== 'race_summary' && getActiveActors(state).some((id) => getPlayer(state, id)?.isAi);
  const calm = idle && !announced.busy && (online || !covered);
  useEffect(() => {
    if (!runsComputers || !computerIsNext || (!calm && !online)) return;
    const pause = !calm ? PATIENCE_MS : online || speed !== 'fast' ? COMPUTER_STEP_MS : COMPUTER_STEP_MS / 2;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      void mutateShared((now) => runSingleAiStep(now) ?? now, undefined, true);
    }, pause);
    return () => window.clearTimeout(timer);
  }, [state, runsComputers, computerIsNext, calm, show.beat, online, speed, mutateShared]);

  const away = useAwaySeats(lan.here, lan.seatOwners);
  const againIds = lan.lobby?.again ?? [];
  const askedAgain = againIds.includes(lan.clientId);
  const againNames = online && over && !isTv && !askedAgain && me
    ? state.players.filter((p) => lan.seatOwners[p.id] && lan.seatOwners[p.id] !== lan.clientId && againIds.includes(lan.seatOwners[p.id]) && !away.has(p.id)).map((p) => p.name)
    : [];
  const againNotice = againNames.length > 0 ? `${listNames(againNames)} ${againNames.length === 1 ? 'wants' : 'want'} to play again.` : null;

  // ---- What it says ----
  const settled = turnLine(shown, meId, { tv: isTv, picked });
  const now = againNotice
    ? { mine: true, text: `${againNotice} Tap “Final result” to join.` }
    : show.settling
      ? { mine: false, text: movingLine(show.now, { ...spot, since: show.since, movers: Object.keys(hops?.at ?? {}) }, meId) }
      : show.prowling
        ? { mine: false, text: monsterLine(shown) }
        // Between two scenes the table behind them still waits for the answer that has set them off.
        : show.waiting && shown.phase === 'racing' ? { mine: false, text: latestNews(shown, meId) } : settled;
  useTableTurn({ mine: now.mine && idle && shown.phase !== 'race_summary' && !over, online, name: 'Magical Athlete' });
  // After a race the page itself tells how it went.
  const news = shown.phase === 'race_summary' ? [] : newsFor(shown, meId, since).filter((text) => text !== now.text);
  const hits = hitsFor(shown, meId, since);
  const line = me
    ? <TurnLine theme="arcade" className="ma-line" mine={now.mine} last={lan.error ?? news}>{now.text}</TurnLine>
    : <WatchingLine last={lan.error ?? news}>{now.text}</WatchingLine>;

  // ---- What this player decides ----
  const top = shown.phase === 'racing' || shown.phase === 'pre_race' ? shown.promptQueue[0] : undefined;
  const mine = top && awake?.id === top.actorPlayerId ? top : undefined;
  const between = shown.phase === 'race_summary' || shown.phase === 'game_over';
  // The list of racers stays the same while the others take theirs.
  const fresh = useFreshScreen(shown.phase === 'draft' ? `${shown.draftWave} ${now.mine}` : question);
  const answers = shown.phase === 'draft' || (shown.phase === 'race_select' && me)
    ? <TeamChoice state={shown} meId={meId} picked={picked} onPicked={(id) => setMark({ question, id })} onAction={act} rows={isPhone} onCards={setCards} />
    : between
      ? <RaceOver state={shown} meId={meId} onGoOn={awake && shown.phase === 'race_summary' ? () => act({ type: 'START_NEXT_RACE' }) : undefined} />
      : mine && <Question state={shown} top={mine} picked={picked} onPicked={(id) => setMark({ question, id })} onAction={act} onCards={setCards} />;
  const decideRef = useRef<HTMLFieldSetElement>(null);
  const decide = answers && <fieldset ref={decideRef} className="ma-settle" disabled={!idle} {...fresh}>{answers}</fieldset>;
  const tip = mine && idle && shown.phase === 'racing' && (
    <div className="tc-theme" data-theme="arcade">
      <CoachTip tips={tips} id="powers" title="Most powers work by themselves">
        Whenever you may decide something, you get a button for it here. A tap on a racer shows its card.
      </CoachTip>
    </div>
  );

  // ---- Keyboard ----
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    if (isTv) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and dialogs of the hub have their own keys.
      if (scene || showKeys || counted || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const key = e.key.toLowerCase();
      if (key === '?') return setShowKeys(true);
      if (key === 'g') return openRules();
      if (key === 'l') return setOpen({ kind: 'log' });
      if (key === '+' || key === '=') return setZoom((z) => Math.min(1.45, z + 0.15));
      if (key === '-') return setZoom((z) => Math.max(0.7, z - 0.15));
      if (key === '0') return setZoom(1);
      const panel = decideRef.current;
      if (!panel || panel.disabled) return;
      const press = (button: Element | null | undefined) => {
        if (!(button instanceof HTMLElement)) return;
        e.preventDefault();
        button.click();
      };
      if (key === 'enter' || key === ' ') {
        // A button that has the focus does what it says.
        if (!(e.target instanceof Element && e.target.closest('button, a, summary, [role="button"]'))) press(panel.querySelector('.ma-go'));
        return;
      }
      const n = Number(key);
      if (!(n >= 1 && n <= 9)) return;
      const numbers = panel.querySelectorAll('.ma-numbers button');
      press((numbers.length > 0 ? numbers : panel.querySelectorAll('[aria-pressed], .ma-option'))[n - 1]);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });
  useTvHotkeys(isTv && !counted, () => setJoining(true), {
    g: openRules,
    l: () => setOpen({ kind: 'log' }),
    h: () => setShowTvTutorial((v) => !v),
  });

  // ---- The parts of the table ----
  const small = isPhone && !isTv;
  const rootRef = useRef<HTMLDivElement>(null);
  // In the draft, a racer goes to whoever takes it.
  useGlide(rootRef, `${match} ${shown.draftWave}`, { hold: shown.phase !== 'draft' });
  const menu = (
    <GameMenu
      theme="arcade" seed={state.seed} guide={MAGICAL_ATHLETE_GUIDE} playing={!over} onRules={openRules}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount, url: role.inviteUrl } : null}
      actions={[
        ...(onTakeSeat && !over ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onTakeSeat }] : []),
        ...(isTv ? [{ id: 'join', label: 'Join code (Q)', icon: <QrCode size={15} />, onClick: () => setJoining(true) }] : []),
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rolls', label: `Dice and walks: ${{ full: 'SLOW', fast: 'FAST', off: 'OFF' }[speed]}`, icon: <Dices size={15} />, keepOpen: true, onClick: cycleRollSpeed },
        { id: 'rules', label: small ? 'All rules and racers' : 'All rules and racers (G)', icon: <BookOpen size={15} />, onClick: openRules },
        { id: 'log', label: small ? 'What happened so far' : 'What happened so far (L)', icon: <ScrollText size={15} />, onClick: () => setOpen({ kind: 'log' }) },
        ...(small || isTv ? [] : [{ id: 'hotkeys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setShowKeys(true) }]),
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );
  const boardRef = useRef<HTMLDivElement>(null);
  // A new part of the game starts at the top of the page, and so does a question that is out of sight.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [shown.phase, shown.raceNumber]);
  const asksMe = Boolean(mine) && idle;
  useEffect(() => {
    const at = decideRef.current?.getBoundingClientRect();
    if (asksMe && at && (at.top < 0 || at.bottom > window.innerHeight)) window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
  }, [asksMe, question]);
  const view: TableView = {
    state: shown, meId, hops, menu, line, decide, hits, tip,
    asked: mine ? racerOf(shown, mine)?.instanceId ?? null : null,
    onCards: setCards, onSpace: (space, racers) => setOpen({ kind: 'space', space, racers }),
  };
  const cam = small && !onTrackTab && hops && !spot.tumbling && <PhoneMoveCam state={shown} hops={hops} />;

  const waitingFor = state.phase === 'race_summary' ? null : getActiveActors(state).find((id) => state.phase !== 'race_select' || (away.has(id) && !getPlayer(state, id)?.isAi)) ?? null;
  const awayBanner = (
    <AwayNote
      lan={lan} seats={state.players} waitingFor={waitingFor}
      onStandIn={(playerId, on) => void mutateShared((s) => applyAction(s, { type: 'STAND_IN', playerId, on }), () => true, true)}
    />
  );
  const awaySlot = <div className="ma-away-slot">{awayBanner}</div>;

  return (
    <div ref={rootRef} className={`ma-root ${isTv ? 'ma-tv' : small ? 'ma-phone' : 'ma-desk'}`} style={{ '--zoom': zoom } as React.CSSProperties}>
      {isTv && lan.roomId ? (
        <>
          {awayBanner}
          <TvView
            {...view} line={now} news={news[0]} roomId={lan.roomId} connected={lan.connected} boardRef={boardRef}
            joining={joining} onJoining={setJoining}
            tutorialOpen={showTvTutorial} onToggleTutorial={() => setShowTvTutorial((v) => !v)}
          />
          <TvTutorialOverlay
            open={showTvTutorial}
            onClose={() => setShowTvTutorial(false)}
            gameName="Magical Athlete"
            accent="#fde047"
            slides={MAGICAL_ATHLETE_TUTORIAL_SLIDES}
            legend={MAGICAL_ATHLETE_TUTORIAL_LEGEND}
          />
        </>
      ) : small ? (
        <PhoneTable {...view} away={awaySlot} tab={tab} onTab={setTab} mine={now.mine && idle} withTv={isHandheld} />
      ) : (
        <DeskTable {...view} away={awaySlot} boardRef={boardRef} onLog={() => setOpen({ kind: 'log' })} />
      )}

      {spot.roll && !scene && (
        <RollSpotlight
          roll={spot.roll} leaving={spot.leaving} tumbling={spot.tumbling} onLand={spot.land} size={isTv ? 'tv' : small ? 'phone' : 'desk'}
          reducedMotion={reducedMotion} walking={Boolean(hops) && !spot.holding} meId={meId} boardRef={boardRef}
        >
          {cam}
        </RollSpotlight>
      )}
      {!spot.roll && !scene && cam && <div className={`ma-roll-spot is-phone${reducedMotion ? ' is-still' : ''}`}>{cam}</div>}

      <Moment {...announced.moment} theme="arcade" hold={announced.hold} />
      {scene && (
        <RaceCutscene
          scene={scene} state={scene.lineup ? show.now : shown} meId={meId} sceneKey={`${match} ${scene.id}`} dice={speed !== 'off'}
          peekBoard={show.peek} onTogglePeek={() => show.setPeek(!show.peek)} onClose={show.closeScene}
          onDisableCutscenes={() => { setCutscenesEnabled(false); show.closeScene(); }}
        />
      )}
      {counted && (
        <FinalCount
          match={match} players={state.players} rows={raceRows(state, meId)} winners={state.winnerIds} reason={tieText(state, meId)}
          meId={meId} theme="arcade" tv={isTv}
          next={(
            <div className="ma-next-wrap">
              {againNotice && <p className="ma-again-wait" role="status">{againNotice}</p>}
              <NextGame lan={lan} seats={state.players} onLocal={onAgain} theme="arcade" tv={isTv} />
            </div>
          )}
        />
      )}

      {open?.kind === 'rules' && <RulesWindow onClose={() => setOpen(null)} onCards={setCards} />}
      {open?.kind === 'log' && <LogWindow state={shown} meId={meId} onClose={() => setOpen(null)} />}
      {open?.kind === 'space' && <SpaceWindow state={shown} space={open.space} racers={open.racers} meId={meId} onClose={() => setOpen(null)} />}
      {cards && <CardsWindow cards={cards} onClose={() => setCards(null)} onRules={open?.kind === 'rules' ? undefined : openRules} />}
      {showKeys && <HotkeysGuideModal title="Keys" shortcuts={HOTKEYS} onClose={() => setShowKeys(false)} />}
    </div>
  );
};
