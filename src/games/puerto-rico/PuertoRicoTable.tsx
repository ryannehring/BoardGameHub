import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Keyboard, ScrollText, Sparkles, UserPlus } from 'lucide-react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { HotkeysGuideModal } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, TurnLine, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone } from '../../hub/useViewport';
import { PLACE_NAME, placeOf, PrActions, type Place, type PrMoves } from './components/PrActions';
import { Barrels, Coins, CoveredContext, FieldArt, Points, Workers } from './components/PrBits';
import { PrEstate } from './components/PrEstate';
import { PrMarket } from './components/PrMarket';
import { PrPlayers } from './components/PrPlayers';
import { PrFields, PrPort } from './components/PrPort';
import { pickedBy, PrRoles } from './components/PrRoles';
import { PrScene, sceneMs } from './components/PrScene';
import { PUERTO_RICO_GUIDE } from './guide';
import {
  autoStaffPlayerInMayor, buildCityBuilding, canBuildBuilding, canDrawHacienda, canTakeField, computeScores, confirmMayorPlacement, getActor, getLegalShipments, getSellableGoods, getTotalGoods, getTradePrice, getWarehouseCapacity,
  pickCraftsmanBonusGood, resolveCaptainStorage, runAiStep, selectRole, sellGoodInTrader, shipGoodsInCaptain, takeSettlerTile, toggleBuildingColonist, toggleIslandColonist, useHaciendaAction as drawField,
} from './puertoRicoEngine';
import { PrCard, PrDialog, PuertoRicoRules, type CardTarget } from './PuertoRicoHelpCard';
import { ALL_BUILDING_IDS, BUILDINGS } from './data';
import { coins, eventText, finalRows, goodWord, isScene, lastRoundText, newsFor, nowText, points, pointsSoFar, roundText, tieText, type SceneEvent } from './tell';
import type { PuertoRicoState } from './types';
import { PHONE_SETUP_WAVES, PR_HOTKEYS, PR_PHONE_TABS, SETUP_LINE_MS, SETUP_WAVES, TAB_OF, type PrPhoneTab } from './viewHelpers';

/** For each step of a computer player: long enough for a piece to travel, and for the eye to go with it. */
const COMPUTER_STEP_MS = 1800;
/** The piece arrives first, and then the pop-up tells about it. */
const SCENE_AFTER_MS = 1000;
/** Whoever is behind sees the newest ones, and the rest is in the list of what happened. */
const MOST_SCENES = 3;
const ROUND_MS = 2600;
/** Whoever has moved on a shared device keeps the table for a moment, to see what came of it. */
const SEE_RESULT_MS = 2400;

function useHolder(next: string | null): string | null {
  const [holder, setHolder] = useState(next);
  useEffect(() => {
    if (next === null || next === holder) return;
    const timer = window.setTimeout(() => setHolder(next), SEE_RESULT_MS);
    return () => window.clearTimeout(timer);
  }, [next, holder]);
  return holder;
}

/** Whether the part of the page where something has to be done is in sight. */
function useInSight(place: Place | null, on: boolean): boolean {
  const [inSight, setInSight] = useState(true);
  useEffect(() => {
    const part = on && place ? document.querySelector(`[data-place="${place}"]`) : null;
    if (!part) { setInSight(true); return; }
    const watch = new IntersectionObserver(([{ intersectionRatio, intersectionRect }]) => setInSight(intersectionRatio > 0.9 || intersectionRect.height > window.innerHeight * 0.45), {
      rootMargin: '-116px 0px 0px 0px', threshold: [0, 0.2, 0.4, 0.6, 0.8, 0.92, 1],
    });
    watch.observe(part);
    return () => watch.disconnect();
  }, [place, on]);
  return inSight;
}

/** How long a step of the game keeps everybody busy: at most the newest pop-ups and one round announcement. */
const tellingMs = (events: NonNullable<PuertoRicoState['events']>, state: PuertoRicoState, scenes: boolean): number => {
  const roundMs = events.some((e) => e.kind === 'round' || e.kind === 'last-round') ? ROUND_MS : 0;
  if (!scenes) return roundMs;
  return roundMs + events.filter(isScene).slice(-MOST_SCENES).reduce((sum, event) => sum + SCENE_AFTER_MS + sceneMs(event, state.players, null), 0);
};

const TIPS: Record<Place, { title: string; text: string }> = {
  roles: { title: 'Pick one card', text: 'Then everybody does what it says, one after another. You go first.' },
  fields: { title: 'What a field needs', text: 'Every field needs a worker. Corn needs nothing else, and the others need their own building as well.' },
  estate: { title: 'Place your workers', text: 'Nothing works without one. Check “Next harvest” to see what it brings.' },
  market: { title: 'Which building?', text: 'Blue, white and brown ones belong to the harvest of the same color. Violet ones help in other ways.' },
  port: { title: 'Loading a ship', text: 'If you can load, you must. A ship takes only one kind. When nobody can load any more, you keep 1 barrel, and the others spoil.' },
};
const TRADER_TIP = { title: 'Selling a barrel', text: 'The dearer the kind, the more coins. Corn brings nothing here, but on a ship it counts like all the others.' };

interface PuertoRicoTableProps {
  state: PuertoRicoState;
  lan: ReturnType<typeof useLanRoom<PuertoRicoState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  onStandIn: (playerId: string, on: boolean) => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const PuertoRicoTable: React.FC<PuertoRicoTableProps> = ({ state, lan, onNewGame, onBackHome, onStandIn, onSit }) => {
  const isPhone = useIsPhone();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('puerto-rico');
  const tips = useFirstTimeTips('puerto-rico');
  const { players, phase } = state;
  const seed = state.seed ?? 0;
  const events = state.events ?? [];
  const newest = events.at(-1)?.id ?? 0;
  const playing = phase !== 'game_over';
  const actor = getActor(state);

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = players.filter((p) => !p.isAi || p.standIn);
  const shared = !online && people.length > 1;
  const holder = useHolder(shared && playing && !players[actor].isAi ? players[actor].id : null);
  const meId = online ? lan.controlledPlayerId : shared ? holder ?? people[0].id : people[0]?.id ?? null;
  const foundSeat = meId === null ? -1 : players.findIndex((p) => p.id === meId);
  const seat = foundSeat >= 0 ? foundSeat : null;
  const me = seat === null ? null : players[seat];
  const mine = playing && me !== null && actor === seat && !me.isAi;
  /** "You" is only clear on a device of one's own. */
  const youId = shared ? null : meId;
  const nameOf = (i: number) => (players[i].id === youId ? 'You' : players[i].name);
  useTableTurn({ mine, online, name: 'Puerto Rico' });

  /** The winner has been named here, so the rest of the table may say it as well. */
  const [counted, setCounted] = useMatchMemory('puerto-rico.counted', seed, false);
  const worth = (i: number) => (counted ? computeScores(state).find((s) => s.playerIndex === i)!.totalVp : pointsSoFar(players[i]));

  // ---- What is chosen on this screen ----
  const [tab, setTab] = useState<PrPhoneTab>('roles');
  const [card, setCard] = useState<CardTarget | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const turn = `${mine} ${state.round} ${state.rolesChosenThisRound} ${phase}`;
  const [look, setLook] = useState<{ turn: string; seat: number } | null>(null);
  /** Somebody else's board, until it is this player's turn. */
  const rawViewed = (look?.turn === turn || !mine ? look?.seat : undefined) ?? seat ?? actor;
  const viewed = players[rawViewed] ? rawViewed : actor;
  useEffect(() => { if (mine) setLook(null); }, [mine, phase]);
  useEffect(() => { setAsking(false); }, [turn]);

  // ---- Pop-ups about what somebody got. A page that has just been opened starts with the next one. ----
  const [seen, setSeen] = useMatchMemory('puerto-rico.seenEvent', seed, newest);
  const waiting = cutscenesEnabled ? events.filter((e): e is SceneEvent => e.id > seen && isScene(e)) : [];
  const next = waiting.at(-MOST_SCENES) ?? waiting[0];
  const [due, setDue] = useState(0);
  useEffect(() => {
    if (!next) return;
    const timer = window.setTimeout(() => setDue(next.id), SCENE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [next?.id]);
  useEffect(() => { if (!cutscenesEnabled && newest > seen) setSeen(newest); }, [cutscenesEnabled, newest]);
  const scene = next && next.id === due ? next : null;
  const closeScene = () => {
    setPeeking(false);
    setSeen(due);
  };
  const covered = Boolean((scene && !peeking) || card || rulesOpen || historyOpen || hotkeysOpen || asking);

  /** Nobody has moved yet: the table is laid out in front of everybody, but not again after a reload. */
  const fresh = state.round === 1 && state.rolesChosenThisRound === 0 && phase === 'select_role';
  const [begun, setBegun] = useMatchMemory('puerto-rico.begun', seed, !fresh);
  const [layOut] = useState(!begun);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  const setup = useSetupChoreography({ matchKey: String(seed), waves: isPhone ? PHONE_SETUP_WAVES : SETUP_WAVES, enabled: fresh && layOut, settleDurationMs: SETUP_LINE_MS });

  const momentId = !playing ? 'over' : state.endGameTriggered ? 'last' : begun ? `round-${state.round}` : 'setup';
  const momentTitle = !playing ? 'The game is over' : state.endGameTriggered ? 'The last round!' : roundText(state, youId).title;
  const momentText = !playing ? 'Now the points are counted.' : state.endGameTriggered ? lastRoundText(state, youId) : roundText(state, youId).text;
  const momentHold = setup.isAnimating || covered || Boolean(next);
  const momentMs = 900 + readingMs(`${momentTitle} ${momentText}`);
  const [seenMoment, setSeenMoment] = useState(momentId);
  const momentOn = momentId !== seenMoment && !momentHold;
  useEffect(() => {
    if (!momentOn) return;
    const timer = window.setTimeout(() => setSeenMoment(momentId), momentMs);
    return () => window.clearTimeout(timer);
  }, [momentOn, momentId, momentMs]);

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const { mutateShared, runsComputers } = lan;
  const computerMoves = playing && players[actor].isAi && runsComputers && !setup.isAnimating && (online || (!covered && !next));
  const told = useRef(begun ? newest : 0);
  useEffect(() => {
    if (!playing || setup.isAnimating) return;
    const news = events.filter((e) => e.id > told.current);
    if (!computerMoves) {
      if (news.length === 0) return;
      const timer = window.setTimeout(() => { told.current = newest; }, tellingMs(news, state, online));
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      told.current = newest;
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared(runAiStep, undefined, true);
    }, COMPUTER_STEP_MS + tellingMs(news, state, online));
    return () => window.clearTimeout(timer);
  }, [state, playing, computerMoves, setup.isAnimating, online, newest, mutateShared]);

  // ---- Moves ----
  const act = (move: (now: PuertoRicoState, seat: number) => PuertoRicoState) => {
    if (seat === null) return;
    void mutateShared(
      // The turn may be over by the time this arrives: then it must not move for somebody else.
      (now) => (now.phase !== 'game_over' && getActor(now) === seat && !now.players[seat].isAi ? move(now, seat) : now),
      (then, now) => now.round === then.round && now.phase === then.phase && now.rolesChosenThisRound === then.rolesChosenThisRound && getActor(now) === getActor(then)
        && JSON.stringify(now.players[seat]) === JSON.stringify(then.players[seat]),
    );
  };
  const goOn = () => act((now, i) => (
    now.phase === 'settler' ? takeSettlerTile(now, i, { kind: 'pass' })
    : now.phase === 'builder' ? buildCityBuilding(now, i, null)
    : now.phase === 'trader' ? sellGoodInTrader(now, i, null)
    : now.phase === 'captain' ? shipGoodsInCaptain(now, i, 'corn', 'pass_wharf')
    : now
  ));
  /** What would be given up by going on without it, or null when there is nothing. */
  const loss = !mine ? null : passText(state, seat!);
  const moves: PrMoves = {
    draw: () => act(drawField),
    placeAll: () => act(autoStaffPlayerInMayor),
    confirmWorkers: () => act(confirmMayorPlacement),
    bonus: (good) => act((now, i) => pickCraftsmanBonusGood(now, i, good)),
    keep: (warehouse, single) => act((now, i) => resolveCaptainStorage(now, i, warehouse, single)),
    pass: () => (loss ? setAsking(true) : goOn()),
  };
  const onWorker: React.ComponentProps<typeof PrEstate>['onWorker'] = (at) => act((now, i) => {
    if ('field' in at) return toggleIslandColonist(now, i, at.field.uid);
    const { uid, buildingId } = at.building;
    if (at.delta === -1) return toggleBuildingColonist(now, i, uid, -1);
    const inside = now.players[i].buildings.find((b) => b.uid === uid)?.colonists ?? 0;
    if (inside < BUILDINGS[buildingId].maxColonists && now.players[i].sanJuanColonists > 0) return toggleBuildingColonist(now, i, uid, 1);
    return inside > 0 ? toggleBuildingColonist(now, i, uid, -1) : now;
  });

  // ---- Where something has to be done ----
  const happening = placeOf(state);
  /** On a phone, what is needed now comes first on its page, and stays there until the page is left. */
  const [first, setFirst] = useState(phase);
  useEffect(() => { setFirst(phase); }, [tab]);
  useEffect(() => { if (happening && TAB_OF[happening] === tab) setFirst(phase); }, [phase]);
  const place = mine ? happening : null;
  const inSight = useInSight(happening, !isPhone);
  const elsewhere = place === 'estate' && viewed !== seat;
  const away = place && ((isPhone ? TAB_OF[place] !== tab : !inSight) || elsewhere) ? place : null;
  const goTo = (to: Place) => {
    if (to === 'estate') setLook(null);
    if (isPhone) setTab(TAB_OF[to]);
    else document.querySelector(`[data-place="${to}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const view = (i: number) => {
    setLook(i === seat ? null : { turn, seat: i });
    if (isPhone) setTab('island');
  };

  // ---- Keyboard ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and dialogs of the hub have their own keys.
      if (scene || hotkeysOpen || document.querySelector('dialog[open]') || (!playing && !counted)) return;
      const key = e.key.toLowerCase();
      if (key === '?') setHotkeysOpen(true);
      else if (key === 'g') setRulesOpen(true);
      else if (key === 'l') setHistoryOpen(true);
      else if (key === 'c') toggleCutscenes();
      else if (key === 'escape') setLook(null);
      else if (state.rolesInGame[Number(key) - 1]) setCard({ kind: 'role', id: state.rolesInGame[Number(key) - 1] });
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // ---- The parts of the table ----
  const menu = (
    <GameMenu
      theme="maritime" seed={seed} guide={PUERTO_RICO_GUIDE} playing={playing} onRules={() => setRulesOpen(true)}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        ...(onSit && playing ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rules', label: isPhone ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => setRulesOpen(true) },
        isPhone
          ? { id: 'log', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => setHistoryOpen(true) }
          : { id: 'hotkeys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setHotkeysOpen(true) },
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );
  const round = <span className="pr-pill" data-last={state.endGameTriggered || undefined}>{!playing ? 'The end' : state.endGameTriggered ? 'Last round' : `Round ${state.round}`}</span>;
  const supply = (
    <button type="button" className="pr-pill pr-supply" onClick={() => setCard({ kind: 'supply' })} aria-label="What is left">
      <Points n={state.vpPool} /><Workers n={state.colonistSupply + state.colonistShip} /><span className="pr-num"><FieldArt tile="quarry" /><b>{state.quarriesRemaining}</b></span>
      {!isPhone && <span>left</span>}
    </button>
  );
  const line = (
    <TurnLine theme="maritime" className="pr-line" mine={mine} last={lan.error ?? (counted ? 'The game is over.' : seat === null ? newsFor(state, seat, youId)[0] ?? null : newsFor(state, seat, youId))}>
      {nowText({ state, seat, mine, shared, counted })}
    </TurnLine>
  );
  const actions = mine && <PrActions key={`${state.round}-${state.rolesChosenThisRound}`} state={state} seat={seat!} away={away} onGo={goTo} moves={moves} />;
  const tip = (at: Place) => {
    if (place !== at || setup.isAnimating || momentOn) return null;
    const { title, text } = phase === 'trader' ? TRADER_TIP : TIPS[at];
    return <div className="pr-tip tc-theme" data-theme="maritime"><CoachTip tips={tips} id={phase === 'trader' ? 'trader' : at} title={title}>{text}</CoachTip></div>;
  };
  const roles = (
    <>
      {tip('roles')}
      <PrRoles
        state={state} picking={place === 'roles'} nameOf={nameOf} onOpen={(id) => setCard({ kind: 'role', id })}
        dealt={(i) => ({ className: setup.waveClass('roles'), style: setup.itemStyle('roles', i, 110) })}
      />
    </>
  );
  const estate = (
    <PrEstate
      state={state} seat={viewed} title={players[viewed].id === youId ? 'Your island' : `${players[viewed].name}’s island`} own={viewed === seat} placing={place === 'estate' && viewed === seat} compact={isPhone}
      points={worth(viewed)} onBuilding={(id) => setCard({ kind: 'building', id })} onField={(tile) => setCard({ kind: 'field', tile })} onWorker={onWorker}
      onHome={me && viewed !== seat ? () => setLook(null) : undefined} tip={tip('estate')}
    />
  );
  const fields = <PrFields state={state} seat={place === 'fields' ? seat : null} onOpen={(tile, index) => setCard({ kind: 'field', tile, index, offer: true })} tip={tip('fields')} />;
  const port = (
    <PrPort
      state={state} seat={place === 'port' ? seat : null} tradeFirst={first === 'trader'} onShip={(good, target) => act((now, i) => shipGoodsInCaptain(now, i, good, target))}
      onSell={(good) => act((now, i) => sellGoodInTrader(now, i, good))} shipTip={phase === 'captain' && tip('port')} tradeTip={phase === 'trader' && tip('port')}
    />
  );
  const market = <PrMarket state={state} seat={seat} buying={place === 'market'} onOpen={(id) => setCard({ kind: 'building', id })} tip={tip('market')} />;
  const roster = <PrPlayers state={state} nameOf={nameOf} worth={worth} viewed={viewed} spots={!isPhone} onView={view} />;

  const over = !playing && !next;
  const countRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!over || counted) return;
    const node = countRef.current;
    if (!node) return;
    // Wait until FinalCount finishes or the player taps "Show the result now".
    const sync = () => { if (node.querySelector('.fc-root[data-over], .fc-back')) setCounted(true); };
    sync();
    const watch = new MutationObserver(sync);
    watch.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-over'] });
    return () => watch.disconnect();
  }, [over, counted, setCounted]);
  const awayNote = <AwayNote lan={lan} seats={players} waitingFor={playing && actor !== seat ? players[actor].id : null} onStandIn={onStandIn} />;
  const byYou = (i: number | undefined) => (i === undefined ? null : nameOf(i));

  return (
    <div className="pr-shell">
      {isPhone && awayNote}
      <CoveredContext.Provider value={covered || setup.isAnimating}>
        {isPhone ? (
          <div className="pr-phone">
            <header className="pr-topbar">{round}{supply}{menu}</header>
            {line}
            <nav className="pr-tabs" aria-label="Pages">
              {PR_PHONE_TABS.map(([id, label, Icon]) => (
                <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} data-call={(place && TAB_OF[place] === id) || undefined} onClick={() => setTab(id)}><Icon size={18} aria-hidden="true" /><span>{label}</span></button>
              ))}
            </nav>
            <main key={tab}>
              {tab === 'roles' && roles}
              {tab === 'market' && market}
              {tab === 'port' && port}
              {tab === 'island' && (first === 'settler' ? <>{fields}{estate}</> : <>{estate}{fields}</>)}
              {tab === 'players' && <>{roster}<p className="pr-note">Tap a name to see that city and island.</p></>}
            </main>
            {me && (
              <button type="button" className="pr-mine" data-glide-spot={`player-${me.id}`} onClick={() => setCard({ kind: 'mine' })} aria-label="What you have">
                <Coins n={me.doubloons} live key={`c-${me.id}`} /><Points n={worth(seat!)} live key={`p-${me.id}`} />
                {me.sanJuanColonists > 0 && <Workers n={me.sanJuanColonists} />}
                <Barrels goods={me.goods} live key={`b-${me.id}`} />
              </button>
            )}
            {actions}
          </div>
        ) : (
          <div className="pr-desk">
            <div className="pr-head">
              <header className="pr-topbar">
                <strong>Puerto Rico</strong>{round}{supply}
                <button type="button" className="pr-btn" onClick={() => setHistoryOpen(true)}><ScrollText size={17} /> What happened</button>
                {menu}
              </header>
              <div className="pr-now" data-mine={mine || undefined}>
                {line}{actions}
                {!mine && happening && happening !== 'estate' && !inSight && <div className="pr-actions"><button type="button" className="pr-btn" onClick={() => goTo(happening)}>See {PLACE_NAME[happening]}</button></div>}
              </div>
              {awayNote}
            </div>
            <main>
              <div className={setup.waveClass('estate')}>{roster}</div>
              <section className="pr-panel" data-place="roles" data-call={place === 'roles' || undefined} aria-label="Role cards">{roles}</section>
              <div className="pr-columns">
                <section className={`pr-panel ${setup.waveClass('estate')}`} data-place="estate" data-call={place === 'estate' || undefined}>{estate}</section>
                <div>
                  <section className={`pr-panel ${setup.waveClass('port')}`} data-place="port" data-call={place === 'port' || undefined}>{port}</section>
                  <section className={`pr-panel ${setup.waveClass('port')}`} data-place="fields" data-call={place === 'fields' || undefined}>{fields}</section>
                </div>
              </div>
              <section className={`pr-panel ${setup.waveClass('market')}`} data-place="market" data-call={place === 'market' || undefined}><h2>Buildings</h2>{market}</section>
            </main>
          </div>
        )}
      </CoveredContext.Provider>

      <SetupStageToast setup={setup} />
      <Moment theme="maritime" hold={momentHold} id={momentId} title={momentTitle} text={momentText} />

      {card && (
        <PrCard
          target={card} state={state} seat={seat} mine={mine} picker={card.kind === 'role' ? byYou(pickedBy(state)[card.id]) : null} onClose={() => setCard(null)}
          onRole={(id) => { setCard(null); act((now, i) => selectRole(now, i, id)); }}
          onBuy={(id) => { setCard(null); act((now, i) => buildCityBuilding(now, i, id)); }}
          onTake={(choice) => { setCard(null); act((now, i) => takeSettlerTile(now, i, choice)); }}
        />
      )}
      {rulesOpen && <PuertoRicoRules onClose={() => setRulesOpen(false)} />}
      {historyOpen && (
        <PrDialog title="What happened" onClose={() => setHistoryOpen(false)} wide>
          <ol className="tc-news pr-history">
            {[...events].reverse().map((event, i, all) => (
              <li key={event.id}>
                {all[i - 1]?.round !== event.round && <h3>Round {event.round}</h3>}
                {eventText(event, players, youId)}
              </li>
            ))}
          </ol>
        </PrDialog>
      )}
      {hotkeysOpen && <HotkeysGuideModal title="Keys" shortcuts={PR_HOTKEYS} onClose={() => setHotkeysOpen(false)} />}
      {asking && loss && (
        <AskFirst title={loss.title} yes={loss.yes} no={loss.no} theme="maritime" onNo={() => setAsking(false)} onYes={() => { setAsking(false); goOn(); }}>{loss.text}</AskFirst>
      )}

      {over && (
        <div className="pr-count" ref={countRef}>
          <FinalCount
            match={seed} players={players} rows={finalRows(state)} winners={state.winnerIndices.map((i) => players[i].id)} reason={tieText(state)} meId={youId} theme="maritime"
            next={<NextGame lan={lan} seats={players} onLocal={onNewGame} theme="maritime" />}
          />
        </div>
      )}
      {scene && (
        <PrScene
          event={scene} players={players} youId={youId} peeking={peeking} onPeek={() => setPeeking((v) => !v)} onClose={closeScene}
          onOff={() => { setCutscenesEnabled(false); closeScene(); }}
        />
      )}
    </div>
  );
};

/** What somebody gives up by going on without a field, a building, a sale or the Wharf. */
function passText(state: PuertoRicoState, seat: number): { title: string; text: string; yes: string; no: string } | null {
  const player = state.players[seat];
  if (state.phase === 'settler' && (canTakeField(state, seat) || canDrawHacienda(state, seat))) {
    return canTakeField(state, seat)
      ? { title: 'Take no field?', text: `A field costs nothing, and your island has room for ${12 - player.island.length} more.`, yes: 'Take no field', no: 'Choose a field' }
      : { title: 'Skip your surprise field?', text: 'Your Hacienda lets you draw a free field from the deck.', yes: 'Take no field', no: 'Go back' };
  }
  if (state.phase === 'builder') {
    const n = ALL_BUILDING_IDS.filter((id) => canBuildBuilding(state, seat, id)).length;
    return n === 0 ? null : { title: 'Build nothing?', text: `With ${coins(player.doubloons)} you could buy ${n === 1 ? 'one building' : `one of ${n} buildings`}. You keep your coins if you go on.`, yes: 'Build nothing', no: 'Choose a building' };
  }
  if (state.phase === 'trader') {
    const best = getSellableGoods(state, seat).map((good) => ({ good, price: getTradePrice(state, seat, good) })).sort((a, b) => b.price - a.price)[0];
    return !best || best.price === 0 ? null : { title: 'Sell nothing?', text: `You could sell 1 ${goodWord(best.good)} for ${coins(best.price)}.`, yes: 'Sell nothing', no: 'Sell a barrel' };
  }
  if (state.phase === 'captain') {
    const best = getLegalShipments(state, seat).sort((a, b) => b.vpEarned - a.vpEarned)[0];
    const spoils = getTotalGoods(player) > 1 + (getWarehouseCapacity(player) > 0 ? 1 : 0);
    return !best ? null : { title: 'Do not use the Wharf?', text: `It could take ${best.quantity} ${goodWord(best.good)}, for ${points(best.vpEarned)}.${spoils ? ' Barrels you cannot keep spoil after this.' : ''}`, yes: 'Go on', no: 'Use the Wharf' };
  }
  return null;
}
