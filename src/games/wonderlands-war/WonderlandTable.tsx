import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Bot, Images, Keyboard, ScrollText, Sparkles, UserPlus, X } from 'lucide-react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { HotkeysGuideModal } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { TableDialog } from '../../hub/TableDialog';
import { NextGame } from '../../hub/tableRoom';
import { useGlide } from '../../hub/useGlide';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useIsPhonePortrait } from '../../hub/useViewport';
import { holdTaps } from '../../hub/taps';
import { listNames } from '../../hub/words';
import { FACTION_FIG_ART, picturesAhead, TABLETOP_BG_ART } from './assets';
import { ALL_OF_THEM, Dock, howMany } from './components/WonderlandDock';
import { OtherPlayers, PlayerSheet } from './components/WonderlandPlayers';
import { ReportWindow } from './components/WonderlandReport';
import { RegionMap, TeaTable, useWalk, WarTable, type ShardRoll } from './components/WonderlandTables';
import { count, FACTION_COLOR, FACTION_NAME, num, REGION_TEXT, wonderText } from './data';
import { actorSeat, apply, breakdown, computerStep, goesOnAlone, publicScore, unitsInRegion } from './engine';
import { WONDERLAND_GUIDE } from './guide';
import { finalRows, momentOf, newsFor, overText, reportMs, tell, valueOf, who, winnersOf, youOf, type View } from './tell';
import type { Action, Player, RegionId, WonderState } from './types';
import { HOTKEYS, isWar, SETUP_SETTLE_MS, SETUP_WAVES } from './viewHelpers';
import { WonderlandHelpCard, type HelpTarget } from './WonderlandHelpCard';
import { SheetsModal } from './WonderlandVisuals';

/** For each step of a computer player: long enough to see it, and to read what it was. */
const TEA_STEP_MS = 1600;
const WAR_STEP_MS = 2000;
const FIRST_CHIP_MS = 2200;
/** A new battle: who is there, and how strong are they? */
const NEW_BATTLE_MS = 3200;
/** The last leader arrives on the map, and then the war takes the table. */
const TO_WAR_MS = 1800;
/** The last chip lies there before the report covers it. */
const SEE_LAST_CHIP_MS = 1100;
/** After the report: the castle flies to its region. */
const AFTER_REPORT_MS = 1500;
/** Something has moved on this screen until now. */
const STILL_MS = 700;
const DIE_IN_AIR_MS = 1000;
const DIE_SHOWN_MS = 2800;

/** How long the table waits before it goes on by itself, counted from the last change. */
function pauseOf(game: WonderState): number {
  if (game.phase === 'report' && game.report) return SEE_LAST_CHIP_MS + reportMs(game.report) + AFTER_REPORT_MS;
  const { battle } = game;
  if (!battle) return TEA_STEP_MS;
  if (!battle.opening) return WAR_STEP_MS;
  return battle.draws === 0 && battle.queue.length + battle.halted.length === battle.participants.length ? NEW_BATTLE_MS : FIRST_CHIP_MS;
}

/** The state has moved on to another question. */
function stepOf(game: WonderState): string {
  const { round, phase, active, players, pending, battle } = game;
  const { teaCards, pos, hatterFree } = players[active];
  return [round, phase, active, actorSeat(game), pending?.kind, pending?.kind === 'supporters' && pending.left, battle?.region, battle?.draws, battle?.halted.length, teaCards, pos, hatterFree].join();
}

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

/** The shard die rolls in front of everybody, once, after the leader has arrived. */
function useShardRoll({ lastRoll: last, seed = 0 }: WonderState, hold: boolean): { roll: ShardRoll | null; due: boolean } {
  const [seen, setSeen] = useMatchMemory('wonderland.roll', seed, last?.id ?? 0);
  const [landed, setLanded] = useState(0);
  const id = last?.id ?? 0;
  const due = id > seen;
  const on = due && !hold;
  useEffect(() => {
    if (!on) return;
    const timers = [window.setTimeout(() => setLanded(id), DIE_IN_AIR_MS), window.setTimeout(() => setSeen(id), DIE_SHOWN_MS)];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [on, id]);
  return { roll: on ? { ...last!, inAir: landed !== id } : null, due: due && landed !== id };
}

interface WonderlandTableProps {
  state: WonderState;
  lan: ReturnType<typeof useLanRoom<WonderState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const WonderlandTable: React.FC<WonderlandTableProps> = ({ state: game, lan, onNewGame, onBackHome, onSit }) => {
  const isPhone = useIsPhone();
  const upright = useIsPhonePortrait();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('wonderlands-war');
  const tips = useFirstTimeTips('wonderlands-war');
  const { players, seed = 0, pending, report, phase, round } = game;
  const over = phase === 'game-over';

  // ---- What this screen still shows, while the state may be further already ----
  const fresh = round === 1 && phase === 'tea' && players.every((player) => player.teaCards === 0 && player.pos < 0);
  const [begun, setBegun] = useMatchMemory('wonderland.begun', seed, !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  useEffect(() => { for (const src of picturesAhead(players.map(({ faction }) => faction))) Object.assign(new Image(), { fetchPriority: 'low', src }); }, [seed]);
  // Only once, not again after a reload.
  const [laying] = useState(!begun);
  const setup = useSetupChoreography({ matchKey: String(seed), waves: SETUP_WAVES, enabled: fresh && laying, settleDurationMs: SETUP_SETTLE_MS });
  const war = isWar(game);
  const [warSeen, setWarSeen] = useState(war);
  useEffect(() => {
    if (war === warSeen) return;
    const timer = window.setTimeout(() => setWarSeen(war), war ? TO_WAR_MS : 0);
    return () => window.clearTimeout(timer);
  }, [war, warSeen]);
  const atWar = war && warSeen;
  const { at, walking } = useWalk(game);
  const { roll, due: rollDue } = useShardRoll(game, walking);
  const [seenReport, setSeenReport] = useMatchMemory('wonderland.seenReport', seed, report?.id ?? 0);
  const [openReport, setOpenReport] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const isNews = Boolean(report && report.id > seenReport);
  useEffect(() => {
    if (!isNews) return;
    if (!cutscenesEnabled) return setSeenReport(report!.id);
    const timer = window.setTimeout(() => setOpenReport(report!.id), SEE_LAST_CHIP_MS);
    return () => window.clearTimeout(timer);
  }, [isNews, report?.id, cutscenesEnabled]);
  const windowOpen = isNews && openReport === report!.id;
  /** The result is known here. */
  const told = !isNews || (windowOpen && peeking);
  // Until then the points, the castles and the news stay as they were.
  const held = useRef({ players, log: game.log });
  if (told && !rollDue) held.current = { players, log: roll ? held.current.log : game.log };
  const shown = held.current;
  const closeReport = () => {
    setPeeking(false);
    setSeenReport(openReport);
  };

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = players.filter((player) => !player.ai || player.standIn);
  const shared = !online && people.length > 1;
  const actor = actorSeat(game);
  const person = actor !== null && !players[actor].ai ? players[actor] : null;
  const still = !walking && !roll && !rollDue && !setup.isAnimating;
  const { holder, cover } = useHandOver(person && still ? { id: String(person.id), name: person.name } : null, shared && !war && !over, 'wonderland', seed);
  const seat = online ? lan.controlledPlayerId : !shared ? String(people[0]?.id ?? '') : over ? null : war ? person && String(person.id) : holder;
  const me = seat ? Number(seat) : null;
  const you = youOf({ me, shared });
  const mine = person !== null && person.id === me && !over;
  const nameOf = (player: Player) => who(player, you).name;
  useTableTurn({ mine: mine && told, online, name: WONDERLAND_GUIDE.name });

  /** The winner has been named here, so the rest of the table may say it as well. */
  const [counted, setCounted] = useMatchMemory('wonderland.counted', seed, false);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!over || !told || counted) return;
    const node = endRef.current;
    if (!node) return;
    const check = () => {
      if (node.querySelector('.fc-root[data-over], .fc-back')) setCounted(true);
    };
    check();
    const obs = new MutationObserver(check);
    obs.observe(node, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-over'] });
    return () => obs.disconnect();
  }, [over, told, counted, setCounted]);
  const scoreOf = ({ id }: Player): number => (over && counted ? breakdown(game, id).total : !told ? report!.before[id] : publicScore(shown.players[id]));

  // ---- What is chosen on this screen ----
  const step = stepOf(game);
  const [picked, setPicked] = useChoice<number | 'head' | null>(step, null);
  const [wanted, setWanted] = useChoice(step, ALL_OF_THEM);
  const [askLeader, setAskLeader] = useChoice<RegionId | null>(step, null);
  const [help, setHelp] = useState<HelpTarget | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [sheetsOpen, setSheetsOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const covered = Boolean((windowOpen && !peeking) || cover || help || logOpen || sheetsOpen || hotkeysOpen || askLeader);

  const act = (action: Action) => lan.mutateShared(
    // The turn may be over by the time this arrives: then it must not act for somebody else.
    (now) => (me !== null && actorSeat(now) === me && !now.players[me].ai ? apply(now, action) : now),
    (then, now) => stepOf(now) === stepOf(then),
  );

  // ---- The big moments ----
  const moment = momentOf(game, atWar || over, you);
  const momentId = begun ? moment.id : 'setup';
  const momentWaits = setup.isAnimating || Boolean(cover) || !told || walking;
  const [momentOver, setMomentOver] = useState(momentId);
  const momentOn = momentId !== momentOver;
  useEffect(() => {
    if (!momentOn || momentWaits) return;
    const timer = window.setTimeout(() => setMomentOver(momentId), 900 + readingMs(`${moment.title} ${moment.text}`));
    return () => window.clearTimeout(timer);
  }, [momentOn, momentWaits, momentId]);

  // ---- What goes on by itself. One device does it: the host’s, or another one while the host is gone. ----
  const { mutateShared, runsComputers } = lan;
  const changedAt = useRef(performance.now());
  useLayoutEffect(() => { changedAt.current = performance.now(); }, [game]);
  /** Nobody else has to read on another device. */
  const alone = !online || people.length === 1;
  const readHere = alone && phase === 'report' && told && !peeking && cutscenesEnabled;
  const goesOn = !over && (goesOnAlone(game) || (actor !== null && players[actor].ai)) && runsComputers;
  const waits = !still || war !== warSeen || momentOn || (alone && covered);
  const pause = pauseOf(game);
  useEffect(() => {
    if (!goesOn || waits) return;
    const ms = readHere ? AFTER_REPORT_MS : Math.max(STILL_MS, pause - (performance.now() - changedAt.current));
    // Chosen from the newest table: another device may have moved in the meantime.
    const timer = window.setTimeout(() => mutateShared((now) => computerStep(now), undefined, true), ms);
    return () => window.clearTimeout(timer);
  }, [game, goesOn, waits, readHere, pause, mutateShared]);

  // ---- The question of this player ----
  const walker = players.find((player) => at[player.id] !== player.pos && !player.ventured);
  const busy = over ? (counted ? overText(game, you) : 'The last battle is over. Now the points are counted.')
    : setup.isAnimating ? 'The table is being laid…'
    : walking && walker ? `${nameOf(walker)} ${walker.id === you ? 'walk' : 'walks'} around the table…`
    : roll?.inAir || rollDue ? `${nameOf(players[game.lastRoll!.seat])} ${game.lastRoll!.seat === you ? 'roll' : 'rolls'} for shards…`
    : roll ? `${nameOf(players[roll.seat])} got ${count(roll.n, 'shard')}: minus ${count(roll.n, 'point')}.`
    : war !== warSeen ? 'All leaders have left the table. The war begins.'
    : !told ? 'The battle is over.'
    : null;
  const asks = mine && busy === null && !cover;
  // The question comes by itself. A tap on the page must not hit the button that is there now.
  useLayoutEffect(() => { if (asks) holdTaps(); }, [asks]);
  const choosing = asks && phase === 'tea' && (!pending || pending.kind === 'poison');
  const regionAsk = !asks ? null
    : pending?.kind === 'supporters' ? `Place ${count(pending.split ? howMany(wanted, pending.left) : pending.left, 'supporter')} in`
    : pending?.kind === 'figure' ? `Send ${wonderText(pending.wonderId)} to`
    : pending?.kind === 'castle' ? 'Build a castle in'
    : phase === 'venture' && !pending ? 'Send your leader to'
    : null;
  const onRegion = (region: RegionId) => {
    if (pending?.kind === 'supporters') act({ type: 'supporters', region, count: pending.split ? howMany(wanted, pending.left) : pending.left });
    else if (pending?.kind === 'figure') act({ type: 'figure', region });
    else if (pending?.kind === 'castle') act({ type: 'castle', region });
    else setAskLeader(region);
  };
  const view: View = { game, me, shared, mine, picked };
  const eager = players.filter((player) => player.id !== me && lan.lobby?.again?.includes(lan.seatOwners[player.id])).map((player) => player.name);
  const news = over ? (eager.length ? `${listNames(eager)} would like to play again.` : null) : newsFor({ game: { ...game, log: shown.log }, me, shared });

  // ---- The page follows what happens, until somebody scrolls: then it waits for their next question ----
  const placing = phase === 'venture' || pending?.kind === 'supporters' || pending?.kind === 'figure' || pending?.kind === 'castle';
  const look = regionAsk || (!walking && !roll && !atWar && placing) ? '.ww-map' : over ? '' : atWar ? '.ww-war' : '.ww-tea';
  const scrolled = useRef(false);
  useEffect(() => {
    if (asks) scrolled.current = false;
    if (!look || scrolled.current) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.querySelector(look)?.scrollIntoView({ block: 'nearest', behavior: calm ? 'instant' : 'smooth' });
  }, [look, asks, game.battle?.region]);
  const byHand = () => { scrolled.current = true; };
  const boardRef = useRef<HTMLDivElement>(null);
  const scene = over ? 'end' : atWar ? `war-${game.battle?.region}` : 'tea';
  useGlide(boardRef, `${seed}-${round}-${scene}`, { hold: (windowOpen && !peeking) || Boolean(cover) });

  // ---- Keyboard ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      // Pop-ups and dialogs have their own keys.
      if ((windowOpen && !peeking) || hotkeysOpen || cover || document.querySelector('dialog[open]') || (over && !counted)) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') setPicked(null);
      else if (key === '?') setHotkeysOpen(true);
      else if (key === 'g') setHelp({ kind: 'rules', part: atWar ? 'war' : 'tea' });
      else if (key === 'l') setLogOpen(true);
      else if (key === 'c') toggleCutscenes();
      else if (key === 'd' || key === 'h') document.querySelector<HTMLButtonElement>(`.ww-ask:not([inert]) [data-key="${key}"]`)?.click();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // ---- The parts of the page ----
  const owner = me === null ? null : shown.players[me];
  const secretsOf = (player: Player) => (over ? 'open' : player.id !== me ? 'closed' : shared && war ? 'folded' : 'open');
  const sheet = (player: Player) => <PlayerSheet player={player} you={you} score={scoreOf(player)} secrets={secretsOf(player)} onHelp={setHelp} />;
  const tip = !asks || covered ? null
    : choosing && !pending && picked === null ? { id: 'cup', title: 'What is on a cup?', text: 'Little figures are supporters, who fight for you on the map. Round pictures are chips for your bag. Tap a cup, and this line says what it brings.' }
    : pending?.kind === 'supporters' ? { id: 'place', title: 'Where do they go?', text: 'You fight for the points of a region only where you have units. The numbers 1., 2., 3. are the order of the battles.' }
    : phase === 'battle' && !pending ? { id: 'draw', title: 'Draw, or stop?', text: 'Your chips add strength, but Madness costs units. A chip that you have drawn comes back only in the next round, so keep some for the other battles.' }
    : null;
  const tipCard = tip && <div className="tc-theme" data-theme="wonderland"><CoachTip key={tip.id} tips={tips} id={tip.id} title={tip.title}>{tip.text}</CoachTip></div>;
  const board = (
    <div className="ww-board" ref={boardRef}>
      {over ? null : atWar && game.battle
        ? <WarTable game={game} me={me} you={you} told={told} onHelp={setHelp} />
        : (
          <TeaTable
            game={game} you={you} choosing={choosing} picked={picked} wide={!upright} shortWords={isPhone} at={at} roll={roll} onPick={setPicked} onHelp={setHelp}
            className={setup.isRevealed('tea') ? '' : 'is-bare'}
          />
        )}
      {isPhone && tip && tip.id !== 'place' && tipCard}
      <RegionMap game={{ ...game, players: shown.players }} you={you} choose={regionAsk} className={setup.waveClass('regions', 'slide')} onChoose={onRegion} onHelp={setHelp} />
    </div>
  );
  const seats = over ? game.ranking.map(({ seat: id }) => players[id]) : players;
  const things = over && counted
    ? <>{seats.map((player) => <React.Fragment key={player.id}>{sheet(player)}</React.Fragment>)}</>
    : <>{owner && sheet(owner)}<OtherPlayers players={shown.players.filter(({ id }) => id !== me)} you={you} scoreOf={scoreOf} onHelp={setHelp} /></>;

  return (
    <div className="ww-shell" data-phone={isPhone || undefined} data-scene={over ? 'end' : atWar ? 'war' : 'tea'} style={{ backgroundImage: `linear-gradient(#0d1a16cc, #0b1512e8), url(${TABLETOP_BG_ART})` }}>
      <AwayNote
        lan={lan} seats={players.map(({ id, name, standIn }) => ({ id: String(id), name, standIn }))} waitingFor={person && !mine ? String(person.id) : null}
        onStandIn={(id, on) => mutateShared((now) => apply(now, { type: 'stand-in', seat: Number(id), on }), () => true, true)}
      />
      <header className="ww-bar">
        <span className="ww-round" title={`Round ${round} of 3`}>{isPhone ? <><small>Round</small> {round}<i>/3</i></> : <>Round {round} of 3 <em>{over ? 'The end' : atWar ? 'War' : 'Tea party'}</em></>}</span>
        <div className="ww-scores">
          {players.map((player) => {
            const bot = Boolean(player.ai && !player.standIn);
            return (
              <button
                key={player.id} type="button" data-now={(actor === player.id && told) || undefined} data-you={player.id === you || undefined} style={{ '--fc': FACTION_COLOR[player.faction] } as React.CSSProperties}
                title={bot ? `${nameOf(player)} (computer)` : undefined}
                onClick={() => setHelp({ kind: 'player', seat: player.id })} aria-label={`${nameOf(player)}${bot ? ', computer' : ''}, ${FACTION_NAME[player.faction]}: ${count(scoreOf(player), 'point')}`}
              >
                <img src={FACTION_FIG_ART[player.faction]} alt="" />
                {!isPhone && <span>{nameOf(player)}</span>}
                {bot && <Bot size={14} className="ww-bot" aria-hidden="true" />}
                <b>{num(scoreOf(player))}</b>
              </button>
            );
          })}
        </div>
        {!isPhone && <button type="button" className="ww-btn is-bar" aria-label="What happened" title="What happened (L)" onClick={() => setLogOpen(true)}><ScrollText /> <span>What happened</span></button>}
        <GameMenu
          theme="wonderland" seed={seed} guide={WONDERLAND_GUIDE} playing={!over} onRules={() => setHelp({ kind: 'rules' })}
          lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
          actions={[
            ...(onSit && !over ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
            { id: 'cutscenes', label: `Pop-ups after a battle: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
            { id: 'rules', label: isPhone ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => setHelp({ kind: 'rules' }) },
            { id: 'sheets', label: 'Sheets of the printed game', icon: <Images size={15} />, onClick: () => setSheetsOpen(true) },
            { id: 'log', label: isPhone ? 'What happened so far' : 'What happened so far (L)', icon: <ScrollText size={15} />, onClick: () => setLogOpen(true) },
            ...(isPhone ? [] : [{ id: 'hotkeys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setHotkeysOpen(true) }]),
          ]}
          onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
        />
      </header>
      <Dock view={view} busy={busy} news={lan.error ?? news} wanted={wanted} onWanted={setWanted} act={act} onPick={setPicked} onHelp={setHelp} />
      <main className="ww-page" onTouchMove={byHand} onWheel={byHand}>
        {board}
        <aside className="ww-rail">{(!isPhone || tip?.id === 'place') && tipCard}{things}</aside>
      </main>

      <SetupStageToast setup={setup} />
      <Moment id={momentId} theme="wonderland" hold={momentWaits} title={moment.title} text={moment.text} />
      {cover}

      {askLeader && person && (
        <AskFirst title={`Send ${shared ? `${person.name}’s` : 'your'} leader to ${REGION_TEXT[askLeader]}?`} yes="Send the leader" theme="wonderland" onNo={() => setAskLeader(null)} onYes={() => { setAskLeader(null); act({ type: 'leader', region: askLeader }); }}>
          {leaderAsk(game, person, askLeader, shared)}
        </AskFirst>
      )}
      {help?.kind === 'player' && (
        <TableDialog className="bgh-dialog ww-help" label={nameOf(players[help.seat])} onDismiss={() => setHelp(null)} maxWidth={440}>
          <button type="button" className="ww-close" onClick={() => setHelp(null)} aria-label={`Close: ${nameOf(players[help.seat])}`}><X size={20} /></button>
          {sheet(shown.players[help.seat])}
          <footer><button type="button" onClick={() => setHelp({ kind: 'leader', faction: players[help.seat].faction })}>About {players[help.seat].faction === 'alice' ? '' : 'the '}{FACTION_NAME[players[help.seat].faction]}</button></footer>
        </TableDialog>
      )}
      {help && help.kind !== 'player' && <WonderlandHelpCard target={help} game={game} you={you} onTarget={setHelp} onSheets={() => { setHelp(null); setSheetsOpen(true); }} onClose={() => setHelp(null)} />}
      {sheetsOpen && <SheetsModal onClose={() => setSheetsOpen(false)} />}
      {hotkeysOpen && <HotkeysGuideModal title="Keys" accentColor="#deb866" shortcuts={HOTKEYS} onClose={() => setHotkeysOpen(false)} />}
      {logOpen && (
        <TableDialog className="bgh-dialog ww-help" label="What happened" onDismiss={() => setLogOpen(false)} maxWidth={560}>
          <header>
            <h2>What happened</h2>
            <button type="button" className="ww-close" onClick={() => setLogOpen(false)} aria-label="Close: What happened"><X size={20} /></button>
          </header>
          <ol className="ww-log">{shown.log.map((line, i) => <li key={shown.log.length - i}>{tell(line, players, you)}</li>)}</ol>
        </TableDialog>
      )}

      {windowOpen && (
        <ReportWindow
          game={game} report={report!} you={you} peeking={peeking} onPeek={() => setPeeking((now) => !now)} onClose={closeReport}
          onOff={() => { setCutscenesEnabled(false); closeReport(); }}
        />
      )}
      {over && told && (
        <div ref={endRef}>
          <FinalCount
            match={seed} players={players.map((player) => ({ id: String(player.id), name: player.name, color: FACTION_COLOR[player.faction], image: FACTION_FIG_ART[player.faction] }))}
            rows={finalRows(game, you)} {...winnersOf(game)} meId={you === null ? null : String(you)} theme="wonderland"
            next={<NextGame lan={lan} seats={players.map(({ id, name }) => ({ id: String(id), name }))} onLocal={onNewGame} theme="wonderland" />}
          />
        </div>
      )}
    </div>
  );
};

/** What it means to send the leader there: it cannot be taken back in this round. */
function leaderAsk(game: WonderState, player: Player, region: RegionId, shared: boolean): string {
  const others = game.players.flatMap((other) => (other.id !== player.id && unitsInRegion(other, region) ? [`${other.name} with ${count(unitsInRegion(other, region), 'unit')}`] : []));
  const own = unitsInRegion(player, region);
  const value = game.tiles[region]?.[game.round - 1] ?? 0;
  return [
    `${shared ? `${player.name} will have` : 'You will have'} ${player.leaderStrength} more strength there. The region is worth ${count(value, 'point')} in this round.`,
    others.length ? `${listNames(others)} ${others.length > 1 ? 'are' : 'is'} there.` : 'Nobody else is there yet.',
    own ? '' : shared ? `${player.name} has no supporters there: a single Madness chip can throw ${player.name} out.` : 'You have no supporters there: a single Madness chip can throw you out.',
  ].filter(Boolean).join(' ');
}
